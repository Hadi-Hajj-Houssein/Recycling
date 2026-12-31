"""Points and environmental impact, both calculated only from collected weights."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from models import Pickup, Recyclable_Item

MATERIALS = ("plastic", "paper", "glass", "metal", "electronics", "organic")
POINTS_PER_KG = 10

# Tonnes of CO2-equivalent avoided per US short ton, when recycled material replaces new material.
# US EPA, WARM version 16 (December 2023), "Recycling" chapter, Exhibit 2-2:
# mixed plastics, mixed paper (general), glass, mixed metals, mixed electronics.
# The exhibit has no recycling value for organic waste, so organic is left out.
EPA_FACTORS = {"plastic": 0.93, "paper": 3.55, "glass": 0.28, "metal": 4.39, "electronics": 0.90}
SHORT_TON_IN_TONNES = 0.90718474
SOURCE = {
    "name": "US EPA, WARM version 16, Recycling, Exhibit 2-2 (December 2023)",
    "url": "https://www.epa.gov/system/files/documents/2024-01/warm_management_practices_v16_dec.pdf",
}


def points_for(weight: float) -> int:
    return round(weight * POINTS_PER_KG)


def factor(material: str) -> float | None:
    value = EPA_FACTORS.get(material)
    return None if value is None else value / SHORT_TON_IN_TONNES


def co2e(material: str, weight: float) -> float:
    return weight * (factor(material) or 0.0)


def collected_by_material(db: Session, **owner) -> dict[str, float]:
    """Weights the company confirmed, for one user (user_id=) or one company (company_id=)."""
    query = select(Recyclable_Item.type, func.coalesce(func.sum(Recyclable_Item.collected_weight), 0.0)).join(
        Pickup, Pickup.id == Recyclable_Item.pickup_id).where(Pickup.status == "collected")
    for key, value in owner.items():
        query = query.where(getattr(Pickup, key) == value)
    found = dict(db.execute(query.group_by(Recyclable_Item.type)).all())
    return {m: round(float(found.get(m, 0.0)), 2) for m in MATERIALS}
