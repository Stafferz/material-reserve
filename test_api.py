import asyncio
from pathlib import Path

import httpx
import main


def test_dispatch_cycle(monkeypatch):
    monkeypatch.setattr(main, "session", None)
    asyncio.run(dispatch_cycle())


async def dispatch_cycle():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=main.app),
                                 base_url="http://test") as api:
        assert (await api.get("/api/state")).json() is None
        demo = Path(__file__).with_name("examples") / "demo.json"
        state = (await api.post("/api/import", files={"file": (demo.name, demo.read_bytes())})).json()
        assert state["free_stock"] == {"CORD": 2, "ONT": 2, "ADAPTER": 1}
        rows = {r["id"]: r for r in state["requests"]}
        assert rows["R102"]["deficit"] == {"CORD": 2, "ONT": 2}
        assert {k for k,r in rows.items() if r["status"] == "reserved"} == {"R101","R103","R104"}
        assert rows["R101"]["items"] == {"CORD": 2, "ONT": 3}
        exported = (await api.get("/api/export")).json()
        assert exported["requests"] == export_rows(state)
        final = (await api.post("/api/requests/R101/cancel")).json()
        assert final["free_stock"] == {"CORD": 0, "ONT": 1, "ADAPTER": 0}
        assert {r["id"]: r["status"] for r in final["requests"]} == {
            "R101": "cancelled", "R102": "reserved", "R103": "reserved", "R104": "reserved"}
        for bad in (b"{", b"{}"):
            assert (await api.post("/api/import", files={"file": ("bad.json", bad)})).is_error
        assert (await api.post("/api/requests/R101/cancel")).status_code == 409
        assert (await api.get("/api/state")).json() == final
        assert (await api.get("/api/export")).json() == {
            "requests": export_rows(final), "free_stock": final["free_stock"]}


def export_rows(state):
    return [{k: v for k, v in row.items() if k != "items"} for row in state["requests"]]

