import json
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

import main


@pytest.fixture
def api(monkeypatch):
    monkeypatch.setattr(main, "session", None)
    with TestClient(main.app) as client:
        yield client


def upload(api, content):
    if not isinstance(content, bytes):
        content = json.dumps(content, ensure_ascii=False).encode("utf-8")
    return api.post("/api/import", files={"file": ("sample.json", content)})


def request(key, priority=1, **items):
    return {"id": key, "priority": priority, "items": items}


def test_order_and_atomic_reservation(api):
    data = {"stock": {"A": 1, "B": 0, "C": 1}, "requests": [
        request("R1", 3, C=1), request("R0", 2, A=1), request("R10", A=1),
        request("R2", A=1), request("R3", 2, C=1), request("R01", A=1, B=1)]}
    result = upload(api, data).json()
    rows = result["requests"]
    assert [r["id"] for r in rows] == ["R01", "R2", "R10", "R0", "R3", "R1"]
    assert [r["status"] for r in rows] == [
        "waiting", "reserved", "waiting", "waiting", "reserved", "waiting"]
    assert rows[0]["deficit"] == {"A": 1, "B": 1}
    assert result["free_stock"] == {"A": 0, "B": 0, "C": 0}
    assert api.get("/api/requests/R01/cancel-preview").json()["released"] == {}
    final = api.post("/api/requests/R2/cancel").json()
    assert [r["status"] for r in final["requests"]] == [
        "waiting", "cancelled", "reserved", "waiting", "reserved", "waiting"]


@pytest.mark.parametrize("bad", [
    b"\xff", b"[]", b'{"stock":{"A":0,"A":1},"requests":[]}',
    b'{"stock":{},"requests":[],"meta":NaN}', {"stock": {"A": -1}, "requests": []},
    {"stock": {"A": True}, "requests": []},
    {"stock": {}, "requests": [request("R", A=0)]},
    {"stock": {}, "requests": [request("R", 4, A=1)]},
    {"stock": {}, "requests": [request("R", A=1), request("R", A=1)]},
    {"stock": {str(i): 1 for i in range(101)}, "requests": []},
    {"stock": {}, "requests": [request(str(i), A=1) for i in range(501)]},
    {"stock": {}, "requests": [request("R", **{str(i): 1 for i in range(21)})]},
])
def test_bad_import_preserves_cancelled_state(api, bad):
    upload(api, {"stock": {"A": 1}, "requests": [request("R", A=1)]}).raise_for_status()
    before = api.post("/api/requests/R/cancel").json()
    response = upload(api, bad)
    assert response.status_code in (400, 422)
    assert response.json()["detail"]
    assert api.get("/api/state").json() == before


def test_limits_replacement_and_repeatability(api):
    stock = {f"M{i}": 50 for i in range(100)}
    requests = [request(f"R{i}", **{f"M{20*(i%5)+j}": 1 for j in range(20)})
                for i in range(500)]
    data = {"stock": stock, "requests": requests[::-1]}
    exports = []
    for _ in range(2):
        before = upload(api, data).json()
        assert len(before["requests"]) == 500
        assert sum(r["status"] == "reserved" for r in before["requests"]) == 250
        assert before["free_stock"] == dict.fromkeys(stock, 0)
        after = api.post("/api/requests/R0/cancel").json()
        assert after["requests"][250]["status"] == "reserved"
        assert after["free_stock"] == before["free_stock"]
        exports.append(api.get("/api/export").content)
    assert exports[0] == exports[1]


def test_empty_state_utf8_export_and_double_click(api):
    assert api.get("/api/export").status_code == 409
    assert api.post("/api/import").status_code == 422
    assert api.post("/api/requests/missing/cancel").status_code == 404
    upload(api, {"stock": {"Кабель": 1}, "requests": [request("Р/1", Кабель=1)]}).raise_for_status()
    with ThreadPoolExecutor(2) as pool:
        replies = list(pool.map(lambda _: api.post("/api/requests/Р%2F1/cancel"), range(2)))
    assert sorted(response.status_code for response in replies) == [200, 409]
    export = api.get("/api/export")
    assert "attachment" in export.headers["content-disposition"]
    assert export.headers["content-type"].startswith("application/json")
    assert json.loads(export.content.decode("utf-8"))["free_stock"] == {"Кабель": 1}

@pytest.mark.parametrize("stock", [{"stock": {"ONT": 2}}, {"warehouses": {"Центр": {"ONT": 2}}}])
def test_export_import_explained(api, stock):
    row = request("R1", ONT=1)
    if "warehouses" in stock:
        row["warehouse"] = "Центр"
    before = upload(api, {**stock, "requests": [row]}).json()
    report = api.get("/api/export").content
    error = upload(api, report)
    assert error.status_code == 400
    assert "отчёт о распределении" in error.json()["detail"]
    assert api.get("/api/state").json() == before


@pytest.mark.parametrize(("data", "fragment"), [
    (b"", "Файл пуст"), (b"{", "строка 1"), (b"\xff", "UTF-8"),
    ({"stock": {}, "requests": [{"id": "R77", "priority": 1}]}, "R77»). В поле items"),
    ({"stock": {"CORD": -1}, "requests": []}, "«CORD» укажите целое число от 0"),
    ({"stock": {}, "requests": [request("R1", 4, ONT=1)]}, "от 1 до 3"),
])
def test_import_explains_correction(api, data, fragment):
    assert fragment in upload(api, data).json()["detail"]

@pytest.mark.parametrize("filename,key", [("demo.json", "R101"), ("warehouses.json", "R1")])
def test_cancel_forecast(api, filename, key):
    from pathlib import Path
    raw = (Path(__file__).parent / "examples" / filename).read_bytes()
    before = upload(api, raw).json()
    path = "/api/requests/" + key
    forecast = api.get(path + "/cancel-preview").json()
    assert api.get("/api/state").json() == before
    token = {"revision": forecast["revision"]}
    after = api.post(path + "/cancel", params=token).json()
    assert after["free_stock"] == forecast["free_stock"]
    assert forecast["allocated"] == (["R102"] if key == "R101" else ["R2"])
    assert all(r["status"] == "reserved" for r in after["requests"] if r["id"] in forecast["allocated"])
    upload(api, raw).raise_for_status()
    assert api.post(path + "/cancel", params=token).status_code == 409
    assert api.get("/api/state").json() == before

@pytest.mark.parametrize("filename,key", [("demo.json", "R101"), ("warehouses.json", "R1")])
def test_restore_shift(api, filename, key, monkeypatch):
    from pathlib import Path
    upload(api, (Path(__file__).parent / "examples" / filename).read_bytes()).raise_for_status()
    before = api.post(f"/api/requests/{key}/cancel").json()
    saved = api.get("/api/export?resumable=true").json()
    monkeypatch.setattr(main, "session", None)
    assert upload(api, saved).json() == before
    assert api.get("/api/export?resumable=true").json() == saved
    saved["free_stock"].clear()
    assert upload(api, saved).is_error
    assert api.get("/api/state").json() == before

@pytest.mark.parametrize("stock,expected", [(1, "waiting"), (2, "reserved")])
def test_reopen_and_resume(api, stock, expected):
    upload(api, {"stock": {"A": stock}, "requests": [request("R1", A=1), request("R2", A=1)]})
    api.post("/api/requests/R1/cancel").raise_for_status()
    final = api.post("/api/requests/R1/reopen").json()
    assert [r["status"] for r in final["requests"]] == ["reserved", expected]
    assert api.post("/api/requests/R1/reopen").status_code == 409
    assert upload(api, api.get("/api/export?resumable=true").json()).json() == final


@pytest.mark.parametrize("filename,key", [("demo.json", "R101"), ("warehouses.json", "R1")])
def test_priority_round_trip(api, filename, key):
    from pathlib import Path
    initial = upload(api, (Path(__file__).parent / "examples" / filename).read_bytes()).json()
    for _ in range(3):
        api.post(f"/api/requests/{key}/cancel").raise_for_status()
        assert api.post(f"/api/requests/{key}/reopen").json() == initial
    assert upload(api, api.get("/api/export?resumable=true").json()).json() == initial


def test_old_reopened_shift_round_trip(api):
    dataset = {"stock": {"A": 1}, "requests": [request("R1", A=1), request("R2", A=1)]}
    upload(api, dataset)
    api.post("/api/requests/R1/cancel")
    old = api.get("/api/export?resumable=true").json()
    old["restore"]["version"] = 2
    old["restore"]["actions"].append(["reopen", "R1"])
    old["requests"][0].update(status="waiting", deficit={"A": 1})
    restored = upload(api, old)
    restored.raise_for_status()
    assert upload(api, api.get("/api/export?resumable=true").json()).json() == restored.json()

def test_tab_cannot_act_on_replaced_shift(api):
    dataset = {"stock": {"A": 1}, "requests": [request("..", A=1)]}
    initial = upload(api, dataset)
    first = initial.headers["ETag"].strip('"')
    preview = api.get("/api/cancel-preview", params={"key": "..", "revision": first})
    preview.raise_for_status()
    cancelled = api.post("/api/cancel", params={"key": "..", "revision": first})
    cancelled.raise_for_status()
    old = cancelled.headers["ETag"].strip('"')
    upload(api, dataset).raise_for_status()
    api.post("/api/cancel", params={"key": ".."}).raise_for_status()
    for path in ("/api/cancel-preview", "/api/export"):
        assert api.get(path, params={"key": "..", "revision": old}).status_code == 409
    assert api.post("/api/reopen", params={"key": "..", "revision": old}).status_code == 409
    assert api.get("/api/state").json()["requests"][0]["status"] == "cancelled"


def test_invalid_saved_types(api):
    original = upload(api, {"stock": {"A": 1}, "requests": []}).json()
    saved = api.get("/api/export?resumable=true").json()
    saved["free_stock"]["A"] = True
    assert upload(api, saved).status_code == 400
    assert api.get("/api/state").json() == original


def test_stale_import_preserves_other_dispatchers_shift(api):
    initial = api.get("/api/state")
    empty_revision = json.loads(initial.headers["ETag"])
    data = {"stock": {"A": 1}, "requests": [request("R1", A=1)]}
    files = {"file": ("new.json", json.dumps(data))}
    loaded = api.post("/api/import", params={"revision": empty_revision}, files=files)
    loaded.raise_for_status()
    before_cancel = json.loads(loaded.headers["ETag"])
    cancelled = api.post("/api/cancel", params={"key": "R1"}).json()
    for stale in (empty_revision, before_cancel):
        assert api.post("/api/import", params={"revision": stale}, files=files).status_code == 409
        assert api.get("/api/state").json() == cancelled


@pytest.mark.parametrize("multiple", [False, True])
def test_stock_conservation_through_random_actions(multiple):
    from random import Random
    from allocation import Dataset, Session

    rng = Random(20261205)
    codes = ["ONT", "CORD", "ADAPTER"]
    for _ in range(50):
        inventories = {name: {c: rng.randint(2, 8) for c in codes} for name in ("Север", "Юг")}
        total = {c: sum(inv[c] for inv in inventories.values()) for c in codes}
        rows = [request(f"R{i}", rng.randint(1, 3),
                        **{c: rng.randint(1, 4) for c in rng.sample(codes, rng.randint(1, 3))})
                for i in range(16)]
        data = {"stock": total, "requests": rows}
        if multiple:
            data = {"warehouses": inventories, "requests": rows}
            for row in rows:
                row["warehouse"] = rng.choice(list(inventories))
        session = Session(Dataset.model_validate(data), "random.json")
        for _ in range(50):
            active = [k for k in session.requests if session.status[k] != "waiting"]
            key = rng.choice(active)
            before = session.status.copy()
            if before[key] == "reserved":
                session.cancel(key)
                assert all(session.status[k] == "reserved" for k in active
                           if k != key and before[k] == "reserved")
            else:
                session.reopen(key)
            report = session.result()
            expected = total.copy()
            local = {name: inv.copy() for name, inv in inventories.items()}
            for row in rows:
                if session.status[row["id"]] == "reserved":
                    for c, qty in row["items"].items():
                        expected[c] -= qty
                        if multiple:
                            local[row["warehouse"]][c] -= qty
            assert expected == report["free_stock"]
            assert min(expected.values()) >= 0
            for row in report["requests"]:
                items = session.requests[row["id"]].items
                missing = {c: n - expected[c] for c, n in items.items() if n > expected[c]}
                if row["status"] == "waiting":
                    assert missing and row["deficit"] == missing
            if multiple:
                for t in report["transfers"]:
                    assert session.status[t["request"]] == "reserved"
                    local[t["destination"]][t["material"]] += t["quantity"]
                    local[t["source"]][t["material"]] -= t["quantity"]
                assert local == report["warehouses"]
                assert all(min(inv.values()) >= 0 for inv in local.values())

def test_version_one_shift_recovers_cancelled_requests(api):
    upload(api, {"stock": {"A": 1}, "requests": [request("R1", A=1), request("R2", A=1)]})
    before = api.post("/api/cancel", params={"key": "R1"}).json()
    saved = api.get("/api/export?resumable=true").json()
    saved["restore"].update(version=1, cancelled=["R1"])
    del saved["restore"]["actions"]
    assert upload(api, saved).json() == before


def test_unreadable_identifier_does_not_replace_shift(api):
    before = upload(api, {"stock": {"A": 1}, "requests": []}).json()
    malformed = b'{"stock":{"\\ud800":1,"\\ud800":2},"requests":[]}'
    error = upload(api, malformed)
    assert error.status_code == 400
    assert "дважды" in error.json()["detail"]
    assert api.get("/api/state").json() == before


@pytest.mark.parametrize("release_stock,expected", [(False, "waiting"), (True, "reserved")])
def test_cancel_waiting_and_resume(api, release_stock, expected):
    upload(api, {"stock": {"A": 1}, "requests": [request("R1", A=1), request("R2", A=1)]})
    state = api.post("/api/cancel", params={"key": "R2"}).json()
    assert [r["status"] for r in state["requests"]] == ["reserved", "cancelled"]
    assert state["free_stock"] == {"A": 0}
    assert api.post("/api/cancel", params={"key": "R2"}).status_code == 409
    if release_stock:
        released = api.post("/api/cancel", params={"key": "R1"}).json()
        assert released["free_stock"] == {"A": 1}
    saved = api.get("/api/export?resumable=true").json()
    upload(api, saved).raise_for_status()
    final = api.post("/api/reopen", params={"key": "R2"}).json()
    assert final["requests"][1]["status"] == expected
    assert final["free_stock"] == {"A": 0}

def test_receipt_fills_created_request_and_replays_after_cancel(api):
    upload(api, {"warehouses": {"North": {}, "South": {}}, "requests": []}).raise_for_status()

    def change(operation, payload):
        revision = api.get("/api/state").headers["etag"].strip('"')
        return api.post("/api/changes/" + operation, params={"revision": revision}, json=payload)

    line = {"items": {"Cable": 12}, "units": {"Cable": "m"}}
    created = change("create", {**line, "id": "R7", "priority": 1, "warehouse": "North"})
    assert created.json()["requests"][0]["status"] == "waiting"
    assert change("receive", {**line, "units": {"Cable": "pcs"}, "warehouse": "South"}).status_code == 422
    received = change("receive", {**line, "warehouse": "South"}).json()
    assert received["requests"][0]["status"] == "reserved"
    assert received["transfers"][0]["source"] == "South"
    after = api.post("/api/cancel", params={"key": "R7"}).json()
    saved = api.get("/api/export?resumable=true").json()
    restored = upload(api, saved).json()
    for key in ("requests", "units", "warehouses", "free_stock", "transfers"):
        assert restored[key] == after[key]

def test_unitless_request_and_shared_receipt(api):
    before = upload(api, {"stock": {"A": 1, "Cable": 0}, "units": {"Cable": "m"}, "requests": []}).json()
    def change(op, payload):
        rev = api.get("/api/state").headers["etag"].strip('"')
        return api.post("/api/changes/" + op, params={"revision": rev}, json=payload)
    req = {"id": "R1", "items": {"A": 2, "Cable": 2}}
    assert change("create", {**req, "units": {"A": "pcs"}}).status_code == 422
    assert api.get("/api/state").json() == before
    assert change("create", {**req, "units": {"Cable": "m"}}).json()["requests"][0]["status"] == "waiting"
    result = change("receive", {"items": {"A": 3, "Cable": 3}}).json()
    assert result["requests"][0]["status"] == "reserved"
    assert result["free_stock"] == {"A": 2, "Cable": 1}
    assert result["units"] == {"Cable": "m"}
    saved = api.get("/api/export?resumable=true").json()
    assert upload(api, saved).json()["free_stock"] == result["free_stock"]

def test_legacy_shift_retains_unit_assigned_by_request(api):
    upload(api, {"stock": {}, "requests": []}).raise_for_status()
    rev = api.get("/api/state").headers["etag"].strip('"')
    api.post("/api/changes/create", params={"revision": rev}, json={
        "id": "R1", "items": {"Cable": 3}, "units": {"Cable": "m"}}).raise_for_status()
    saved = api.get("/api/export?resumable=true").json()
    saved["restore"]["version"] = 4
    saved["restore"]["dataset"]["stock"]["Cable"] = 0
    saved["free_stock"]["Cable"] = 0
    assert upload(api, saved).json()["units"] == {"Cable": "m"}
    current = api.get("/api/export?resumable=true").json()
    assert current["restore"]["version"] == 5
    assert upload(api, current).json()["units"] == {"Cable": "m"}

def test_delete_and_withdraw_replay(api):
    upload(api, {"warehouses":{"W":{"A":3}}, "requests":[
        {"id":"R1","warehouse":"W","priority":1,"items":{"A":3}},
        {"id":"R2","warehouse":"W","priority":2,"items":{"A":1}}]}).raise_for_status()
    def rev():
        return api.get("/api/state").headers["etag"].strip('"')
    def withdraw(items):
        return api.post("/api/changes/withdraw",params={"revision":rev()},json={"warehouse":"W","items":items})
    assert withdraw({"A":1}).status_code == 422
    deleted = api.post("/api/delete",params={"key":"R1","revision":rev()}).json()
    assert [(r["id"],r["status"]) for r in deleted["requests"]] == [("R2","reserved")]
    missing = withdraw({"A":1,"B":2})
    assert missing.status_code == 422
    assert missing.json()["detail"] == "Материала «B» на выбранном складе нет."
    final = withdraw({"A":1}).json()
    assert final["warehouses"] == {"W":{"A":1}}
    saved = api.get("/api/export?resumable=true").json()
    restored = upload(api,saved).json()
    assert restored["requests"] == final["requests"]
    assert restored["free_stock"] == final["free_stock"] == {"A":1}
