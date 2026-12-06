import re
from typing import Annotated, Literal

from pydantic import BaseModel, Field, model_validator

Code = Annotated[str, Field(min_length=1)]
Quantity = Annotated[int, Field(strict=True, gt=0)]
Balance = Annotated[int, Field(strict=True, ge=0)]


class Request(BaseModel):
    warehouse: Code | None = None
    id: Code
    priority: Annotated[int, Field(strict=True, ge=1, le=3)]
    items: Annotated[dict[Code, Quantity], Field(min_length=1, max_length=20)]


class Change(BaseModel):
    warehouse: Code | None = None
    items: Annotated[dict[Code, Quantity], Field(min_length=1, max_length=20)]
    units: dict[Code, Literal["pcs", "m"]] = Field(default_factory=dict)
    id: Code | None = None
    priority: Annotated[int, Field(strict=True, ge=1, le=3)] = 2


class Dataset(BaseModel):
    units: dict[Code, Literal["pcs", "m"]] = Field(default_factory=dict)
    stock: Annotated[dict[Code, Balance], Field(max_length=100)] | None = None
    warehouses: Annotated[dict[Code, dict[Code, Balance]], Field(min_length=1)] | None = None
    requests: Annotated[list[Request], Field(max_length=500)]

    @model_validator(mode="after")
    def check_keys(self):
        if len({r.id for r in self.requests}) != len(self.requests):
            raise ValueError("Повторяется номер заявки")
        if (self.stock is None) == (self.warehouses is None):
            raise ValueError("Укажите stock для одного склада или warehouses для нескольких")
        codes = set(self.stock or {})
        for inventory in (self.warehouses or {}).values():
            codes.update(inventory)
        for request in self.requests:
            if self.warehouses and request.warehouse not in self.warehouses:
                raise ValueError(f"{request.id}: укажите существующий склад назначения")
            if self.stock is not None and request.warehouse is not None:
                raise ValueError("Для назначения склада используйте warehouses")
            codes.update(request.items)
        if self.units.keys() - codes:
            raise ValueError("Единица указана для неизвестного материала.")
        if len(codes) > 100:
            raise ValueError("В наборе больше 100 материалов")
        return self


def request_number_key(identifier):
    parts = re.split(r"([0-9]+)", identifier)
    # Compare numeric segments by magnitude without converting IDs to integers.
    for i in range(1, len(parts), 2):
        digits = parts[i].lstrip("0") or "0"
        parts[i] = (len(digits), digits)
    return tuple(parts), identifier


def order(request):
    return request.priority, request_number_key(request.id)


class Session:
    def __init__(self, dataset, filename):
        self.dataset = dataset
        self.actions = []
        self.units = dataset.units.copy()
        self.filename = filename
        self.by_warehouse = {name: stock.copy() for name, stock in (dataset.warehouses or {}).items()}
        self.sources = {}
        self.free = dict(dataset.stock or {})
        for inventory in self.by_warehouse.values():
            for code, count in inventory.items():
                self.free[code] = self.free.get(code, 0) + count
        self.requests = {r.id: r for r in sorted(dataset.requests, key=order)}
        self.status = dict.fromkeys(self.requests, "waiting")
        self.allocate()

    def change(self, operation, change, *, legacy=False):
        codes = set(self.free) | self.units.keys()
        for request in self.requests.values():
            codes.update(request.items)
        if operation != "withdraw" and len(codes | change.items.keys()) > 100:
            raise ValueError("В наборе больше 100 материалов")
        if change.units.keys() - change.items.keys():
            raise ValueError("Проверьте единицы измерения.")
        for code, unit in change.units.items():
            if operation == "receive" and not legacy and code in codes and code not in self.units:
                raise ValueError("Нельзя менять единицу существующего материала при поступлении.")
            if operation == "create" and not legacy and code in codes and code not in self.units:
                raise ValueError("У материала нет единицы. В заявке выберите «Без единицы».")
            if code in self.units and self.units[code] != unit:
                raise ValueError("Материал уже имеет другую единицу измерения.")
        if self.by_warehouse and change.warehouse not in self.by_warehouse:
            raise ValueError("Выберите склад.")
        if not self.by_warehouse and change.warehouse is not None:
            raise ValueError("В файле не указаны склады.")
        if operation == "withdraw":
            inventory = self.by_warehouse[change.warehouse] if self.by_warehouse else self.free
            for code in change.items:
                if code not in inventory:
                    location = "на выбранном складе" if self.by_warehouse else "в общем запасе"
                    raise ValueError(f"Материала «{code}» {location} нет.")
            for code, qty in change.items.items():
                if qty > inventory[code]:
                    raise ValueError(f"Недостаточно материала «{code}»: доступно {inventory[code]}, указано {qty}.")
            for code, qty in change.items.items():
                self.free[code] -= qty
                if self.by_warehouse:
                    inventory[code] -= qty
            self.actions.append([operation, change.model_dump(exclude_none=True)])
            return
        if operation == "create":
            if not change.id or change.id in self.requests:
                raise ValueError("Укажите уникальный номер заявки.")
            if len(self.requests) >= 500:
                raise ValueError("Достигнут предел в 500 заявок.")
            request = Request.model_validate(change.model_dump())
            self.requests[request.id] = request
            self.requests = dict(sorted(self.requests.items(), key=lambda pair: order(pair[1])))
            self.status[request.id] = "waiting"
        else:
            for code, quantity in change.items.items():
                self.free[code] = self.free.get(code, 0) + quantity
                if self.by_warehouse:
                    inventory = self.by_warehouse[change.warehouse]
                    inventory[code] = inventory.get(code, 0) + quantity
        self.units.update(change.units)
        self.allocate()
        self.actions.append(["legacy_create" if legacy and operation == "create" else operation, change.model_dump(exclude_none=True)])

    def delete_request(self, key):
        if key not in self.requests:
            raise ValueError("Заявка не найдена")
        if self.status[key] == "reserved":
            self.release(key)
        del self.requests[key]
        del self.status[key]
        self.allocate()
        self.actions.append(["delete", key])

    def deficit(self, request):
        return {code: qty - self.free.get(code, 0) for code, qty in request.items.items()
                if qty > self.free.get(code, 0)}

    def allocate(self):
        for key, request in self.requests.items():
            if self.status[key] == "waiting" and not self.deficit(request):
                for code, qty in request.items.items():
                    self.free[code] -= qty
                    if self.by_warehouse:
                        self.reserve_from_warehouses(request, code, qty)
                self.status[key] = "reserved"

    def reserve_from_warehouses(self, request, code, needed):
        destination = request.warehouse
        donors = [destination, *(name for name in sorted(self.by_warehouse) if name != destination)]
        for name in donors:
            inventory = self.by_warehouse[name]
            take = min(needed, inventory.get(code, 0))
            if take:
                inventory[code] -= take
                self.sources.setdefault(request.id, []).append((name, code, take))
                needed -= take
            if needed == 0:
                break

    def release(self, key):

        for code, qty in self.requests[key].items.items():
            self.free[code] += qty
        for name, code, qty in self.sources.pop(key, []):
            self.by_warehouse[name][code] += qty
        self.status[key] = "waiting"

    def cancel(self, key):
        if self.status[key] == "cancelled":
            raise ValueError("Заявка уже отменена.")
        if self.status[key] == "reserved":
            self.release(key)
        self.actions.append(["cancel", key])
        self.status[key] = "cancelled"
        self.allocate()

    def reopen(self, key, *, legacy=False):
        if self.status.get(key) != "cancelled":
            raise ValueError("Вернуть в работу можно только отменённую заявку.")
        if not legacy:
            # Reconsider the lower-ranked suffix, keeping earlier reservations intact.
            rank = order(self.requests[key])
            for other, request in self.requests.items():
                if self.status[other] == "reserved" and order(request) > rank:
                    self.release(other)
        self.status[key] = "waiting"
        self.allocate()
        self.actions.append(["legacy_reopen" if legacy else "reopen", key])

    def result(self, *, include_items=False):
        result = {
            "free_stock": self.free.copy(),
            "requests": [
                {"id": key, "priority": request.priority, "status": self.status[key],
                 **({"items": request.items.copy()} if include_items else {}),
                 **({"warehouse": request.warehouse} if self.by_warehouse else {}),
                 "deficit": self.deficit(request) if self.status[key] == "waiting" else {}}
                for key, request in self.requests.items()
            ],
        }
        if self.units:
            result["units"] = self.units.copy()
        if self.by_warehouse:
            result["warehouses"] = self.by_warehouse
            result["transfers"] = [
                {"request": key, "source": name, "destination": self.requests[key].warehouse,
                 "material": code, "quantity": qty}
                for key, sources in self.sources.items() for name, code, qty in sources
                if name != self.requests[key].warehouse
            ]
        return result

    def report(self):
        state = self.result()
        rows = sorted(state["requests"], key=lambda row: request_number_key(row["id"]))
        report = {
            "requests": [
                {"id": row["id"], "status": row["status"], "shortages": row["deficit"]}
                for row in rows
            ],
            "free_stock": state["free_stock"],
        }
        if self.by_warehouse:
            for entry, row in zip(report["requests"], rows):
                entry["warehouse"] = row["warehouse"]
            report["warehouses"] = state["warehouses"]
            report["transfers"] = state["transfers"]
        return report
