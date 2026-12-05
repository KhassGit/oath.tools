"""Observed growth metadata from official market lots, not a balance formula."""

import math

# Seven defensive T0 IDs with positive growth in the verified Patch 103 sample.
OBSERVED_GROWTH_AFFIXES = frozenset(
    {
        "riven95_life",
        "riven95_es_local_small",
        "riven95_evasion_local_small",
        "riven95_armour_local_small",
        "riven95_es_global",
        "riven95_life_pct_ng",
        "riven95_es_pct_ng",
    }
)


def growth_factor(affix_id, value):
    if (
        isinstance(affix_id, str)
        and affix_id.lower() in OBSERVED_GROWTH_AFFIXES
        and type(value) in (float, int)
        and 1 < value <= 100
    ):
        return value
    return None


def growth_source(affix_id, value):
    factor = growth_factor(affix_id, value)
    if factor is None:
        return None
    data = {"factor": factor}
    # Fit the observed 0.02 grid only. The API does not provide the donor RT,
    # and this estimate must never be treated as the drop source of the base.
    candidate = (factor - 1) * 50
    tier = round(candidate)
    if tier > 0 and math.isclose(candidate, tier, rel_tol=0, abs_tol=0.00005):
        data["estimatedRt"] = tier
    return data
