import json
from copy import deepcopy
from uuid import uuid4
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from allocation import Change, Dataset, Session

app = FastAPI(title="Резерв материалов")
session: Session | None = None
EMPTY_REVISION = "empty"


class ImportProblem(ValueError):
    """Сообщение для диспетчера при отказе в импорте."""


def unique_fields(pairs):
    fields = {}
    for name, value in pairs:
        if name in fields:
            raise ImportProblem(f"Поле «{name}» указано дважды. Оставьте одно значение.")
        fields[name] = value
    return fields


def invalid_constant(token):
    raise ImportProblem(f"Недопустимое значение {token}")


def explain_issue(issue, data):
    path = list(issue["loc"])
    if issue["type"] == "value_error":
        return str(issue["ctx"]["error"])
    location = "Входной файл"
    if path[:1] == ["requests"] and len(path) >= 2 and isinstance(path[1], int):
        index = path[1]
        row = data["requests"][index]
        location = f"Заявка №{index + 1} в списке"
        if isinstance(row, dict) and isinstance(row.get("id"), str):
            location += f" («{row['id']}»)"
        path = path[2:]
    field = path[0] if path else None
    hints = {
        "id": "Укажите непустой текстовый номер в поле id.",
        "priority": "Укажите приоритет целым числом от 1 до 3 в поле priority.",
        "warehouse": "Укажите название склада текстом в поле warehouse.",
        "requests": "В поле requests нужен список до 500 заявок в квадратных скобках.",
        "units": "В поле units укажите код материала и единицу m или pcs.",
        "items": "В поле items укажите от 1 до 20 материалов и количество каждого.",
        "stock": "В поле stock укажите остатки по кодам материалов (до 100 кодов).",
        "warehouses": "В поле warehouses укажите хотя бы один склад и его остатки.",
    }
    hint = hints.get(field, "Укажите данные в виде JSON-объекта в фигурных скобках.")
    if path[-1:] == ["[key]"]:
        hint = "Введите непустое название склада или код материала."
    elif field in ("stock", "items", "warehouses") and len(path) > 1:
        if field == "warehouses":
            location = f"Склад «{path[1]}»"
        if field == "warehouses" and len(path) == 2:
            hint = "Укажите остатки в виде пар «код материала — количество»."
        else:
            minimum = 1 if field == "items" else 0
            hint = f"Для материала «{path[-1]}» укажите целое число от {minimum} без кавычек."
    return f"{location}. {hint}"


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/api/state")
async def state():
    if not session:
        return JSONResponse(None, headers={"ETag": f'"{EMPTY_REVISION}"'})
    return JSONResponse({"filename": session.filename, **session.result(include_items=True)},
                        headers={"ETag": f'"{session.revision}"'})


def check_revision(revision):
    current = session.revision if session else EMPTY_REVISION
    if revision is not None and revision != current:
        raise HTTPException(409, "Данные смены изменились. Обновите страницу и повторите действие.")


@app.post("/api/import")
async def import_file(file: UploadFile | None = File(None), revision: str | None = None):
    global session
    if file is None:
        raise HTTPException(422, "Сначала выберите JSON-файл с исходными заявками и остатками.")
    try:
        contents = (await file.read()).decode("utf-8-sig")
        if not contents.strip():
            raise ImportProblem("Файл пуст. Выберите файл с заявками и остатками.")
        data = json.loads(contents,
                          object_pairs_hook=unique_fields, parse_constant=invalid_constant)
        report = None
        actions = []
        if isinstance(data, dict) and "restore" in data:
            report = dict(data)
            saved = report.pop("restore")
            if (not isinstance(saved, dict) or type(saved.get("version")) is not int
                    or saved["version"] not in (1, 2, 3, 4, 5)):
                raise ImportProblem("Неизвестная версия сохранённой смены.")
            if saved["version"] == 1:
                cancelled = saved.get("cancelled")
                if not isinstance(cancelled, list):
                    raise ImportProblem("Повреждён список отмен.")
                actions = [["cancel", key] for key in cancelled]
            else:
                actions = saved.get("actions")
            if not isinstance(actions, list):
                raise ImportProblem("Повреждена история действий смены.")
            data = saved.get("dataset")
        elif isinstance(data, dict) and "free_stock" in data and "requests" in data and "stock" not in data:
            raise ImportProblem("Вы выбрали отчёт о распределении. Для новой смены загрузите исходный файл с заявками и начальными остатками, например demo.json.")
        dataset = Dataset.model_validate(data)
        restored = Session(dataset, file.filename)
        for entry in actions:
            if not isinstance(entry, list) or len(entry) != 2:
                raise ImportProblem("Повреждена запись истории смены.")
            operation, key = entry
            if operation in ("create", "receive", "withdraw", "legacy_create") and saved["version"] >= 4:
                try:
                    restored.change("create" if operation == "legacy_create" else operation, Change.model_validate(key),
                                    legacy=saved["version"] == 4 or operation in ("legacy_create", "receive"))
                except ValueError as error:
                    raise ImportProblem("Повреждена запись истории смены.") from error
                continue
            if not isinstance(key, str):
                raise ImportProblem("Повреждена запись истории смены.")
            if operation == "delete" and key in restored.requests:
                restored.delete_request(key)
            elif operation == "cancel" and restored.status.get(key) in ("reserved", "waiting"):
                restored.cancel(key)
            elif operation in ("reopen", "legacy_reopen") and restored.status.get(key) == "cancelled":
                restored.reopen(key, legacy=saved["version"] == 2 or operation == "legacy_reopen")
            else:
                raise ImportProblem("Неверная последовательность действий в сохранённой смене.")
        if report is not None and json.dumps(report, sort_keys=True) != json.dumps(restored.result(), sort_keys=True):
            raise ImportProblem("Результат в файле расходится с расчётом. Выберите исходную копию сохранённой смены.")
    except ValidationError as error:
        issue = error.errors()[0]
        message = explain_issue(issue, data).encode("utf-8", "backslashreplace").decode()
        raise HTTPException(422, message) from error
    except UnicodeDecodeError as error:
        raise HTTPException(400, "Сохраните исходный JSON-файл в кодировке UTF-8 и загрузите снова.") from error
    except json.JSONDecodeError as error:
        raise HTTPException(400, f"Ошибка в записи JSON (строка {error.lineno}, столбец {error.colno}). Проверьте кавычки, запятые и скобки в этом месте.") from error
    except RecursionError as error:
        raise HTTPException(400, "Слишком много вложенных объектов. Проверьте структуру файла по примеру demo.json.") from error
    except ImportProblem as error:
        message = str(error).encode("utf-8", "backslashreplace").decode()
        raise HTTPException(400, message) from error
    except ValueError as error:
        raise HTTPException(400, "Проверьте длину чисел в файле и загрузите его снова.") from error
    check_revision(revision)
    session = restored
    session.revision = uuid4().hex
    return await state()


def forecast_change(key, revision, operation):
    check_revision(revision)
    if not session or key not in session.requests:
        raise HTTPException(404, "Заявка не найдена. Обновите страницу.")
    forecast = deepcopy(session)
    try:
        operation(forecast, key)
    except ValueError as error:
        raise HTTPException(409, str(error)) from error
    return forecast


@app.get("/api/requests/{key:path}/reopen-preview")
@app.get("/api/reopen-preview")
async def preview_reopen(key: str, revision: str | None = None):
    forecast = forecast_change(key, revision, Session.reopen)
    return {
        "revision": session.revision,
        "status": forecast.status[key],
        "displaced": [k for k in forecast.requests if session.status[k] == "reserved"
                      and forecast.status[k] == "waiting"],
        "allocated": [k for k in forecast.requests if session.status[k] == "waiting"
                      and forecast.status[k] == "reserved"],
        "free_stock": forecast.free,
    }


@app.get("/api/requests/{key:path}/cancel-preview")
@app.get("/api/cancel-preview")
async def preview_cancel(key: str, revision: str | None = None):
    forecast = forecast_change(key, revision, Session.cancel)
    return {
        "revision": session.revision,
        "released": session.requests[key].items if session.status[key] == "reserved" else {},
        "allocated": [k for k in forecast.requests if session.status[k] == "waiting"
                      and forecast.status[k] == "reserved"],
        "free_stock": forecast.free,
    }


@app.post("/api/requests/{key:path}/cancel")
@app.post("/api/cancel")
async def cancel(key: str, revision: str | None = None):
    check_revision(revision)
    if not session or key not in session.requests:
        raise HTTPException(404, "Заявка не найдена")
    try:
        session.cancel(key)
        session.revision = uuid4().hex
    except ValueError as error:
        raise HTTPException(409, str(error)) from error
    return await state()


@app.post("/api/requests/{key:path}/reopen")
@app.post("/api/reopen")
async def reopen(key: str, revision: str | None = None):
    check_revision(revision)
    if not session or key not in session.requests:
        raise HTTPException(404, "Заявка не найдена. Обновите страницу.")
    try:
        session.reopen(key)
    except ValueError as error:
        raise HTTPException(409, str(error)) from error
    session.revision = uuid4().hex
    return await state()


@app.post("/api/delete")
async def delete_request(key: str, revision: str):
    check_revision(revision)
    if not session or key not in session.requests:
        raise HTTPException(404, "Заявка не найдена")
    session.delete_request(key)
    session.revision = uuid4().hex
    return await state()


@app.post("/api/changes/{operation}")
async def edit_shift(operation: str, change: Change, revision: str):
    global session
    check_revision(revision)
    if operation not in ("create", "receive", "withdraw"):
        raise HTTPException(404)
    target = session or Session(Dataset(stock={}, requests=[]), "shift.json")
    try:
        target.change(operation, change)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    session = target
    session.revision = uuid4().hex
    return await state()


@app.get("/api/export")
async def export(resumable: bool = False, revision: str | None = None):
    check_revision(revision)
    if not session:
        raise HTTPException(409, "Сначала загрузите набор")
    if resumable:
        result = session.result()
        result["restore"] = {"version": 5 if any(a[0] in ("create", "legacy_create", "receive", "delete", "withdraw") for a in session.actions) else 3, "dataset": session.dataset.model_dump(exclude_none=True),
                             "actions": session.actions}
        return JSONResponse(result, headers={"Content-Disposition": 'attachment; filename="shift.json"'})
    content = json.dumps(session.report(), ensure_ascii=False, indent=2) + "\n"
    return Response(content, media_type="application/json", headers={
        "Content-Disposition": 'attachment; filename="result.json"'
    })


frontend = Path(__file__).parent / "frontend"


@app.get("/", include_in_schema=False)
async def home():
    index = frontend / "index.html"
    if index.is_file():
        return FileResponse(index)
    return RedirectResponse("/docs")


app.mount("/", StaticFiles(directory=frontend, html=True), name="frontend")
