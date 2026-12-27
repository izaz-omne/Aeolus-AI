"""Check ERA5, our wind source, against nine sites in Bangladesh where wind was measured.

    python scripts/validate_masts.py <folder>

Measured: Jacobson et al., "Assessing the Wind Energy Potential in Bangladesh", NREL/TP-5000-71077
(2018), Table 2 for the places and the data tables of its appendix for the averages. Seven towers
have two cups at each height; the average of both is used. Two sites have a SODAR, which measures
with sound. The highest height that all sites share is about 80 m (Chandpur: 60 m).

The folder holds for each site the answer of the Open-Meteo archive API as <name>.json: models=era5,
wind_speed_10m and wind_speed_100m in m/s, the place and the dates below. The wind at the height of
the cups comes from these two heights, hour by hour, with the power law.
Writes app/data/masts.json. No package outside Python is needed.
"""

import json
import math
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "app" / "data" / "masts.json"
# name, kind, lat, lon, from, to, height m, measured averages m/s, hours that were kept %, PDF page
SITES = (
    (
        "Rajshahi",
        "tower",
        24.17035,
        88.90734,
        "2014-06-11",
        "2017-12-20",
        80.2,
        (4.060, 4.167),
        (84.45, 75.34),
        83,
    ),
    (
        "Chandpur",
        "tower",
        23.21116,
        90.64237,
        "2014-06-11",
        "2017-12-04",
        59.9,
        (4.093, 4.123),
        (77.37, 74.86),
        90,
    ),
    (
        "Sitakunda",
        "tower",
        22.60416,
        91.6601,
        "2014-12-18",
        "2016-12-20",
        80.0,
        (4.015, 4.009),
        (86.71, 81.13),
        97,
    ),
    (
        "Parkay Beach",
        "tower",
        22.18513,
        91.81767,
        "2014-12-21",
        "2017-07-14",
        79.8,
        (5.218, 5.167),
        (84.51, 84.71),
        104,
    ),
    (
        "Mymensingh",
        "tower",
        24.71546,
        90.4668,
        "2015-08-13",
        "2017-12-13",
        80.2,
        (3.591, 3.461),
        (91.95, 74.34),
        110,
    ),
    (
        "Mirzapur",
        "tower",
        24.37778,
        91.57462,
        "2015-10-19",
        "2017-11-22",
        80.0,
        (3.630, 3.700),
        (46.90, 41.62),
        116,
    ),
    (
        "Mongla",
        "tower",
        22.47342,
        89.56826,
        "2015-10-31",
        "2017-12-25",
        80.2,
        (4.494, 4.470),
        (94.67, 92.76),
        122,
    ),
    (
        "Rangpur",
        "sodar",
        25.60641,
        89.06877,
        "2015-08-04",
        "2017-04-19",
        80.0,
        (4.04,),
        (59.43,),
        128,
    ),
    (
        "Inani Beach",
        "sodar",
        21.14732,
        92.07575,
        "2014-07-25",
        "2015-08-02",
        80.0,
        (5.282,),
        (89.67,),
        134,
    ),
)


def at_height(v10: float, v100: float, height: float) -> float:
    low, high = max(v10, 0.1), max(v100, 0.1)
    return low * (height / 10) ** math.log10(high / low)


def main(folder: Path) -> None:
    rows = []
    for name, kind, lat, lon, start, end, height, speeds, kept, page in SITES:
        path = folder / f"{name.split()[0].lower()}.json"
        hourly = json.loads(path.read_text(encoding="utf-8"))["hourly"]
        if (hourly["time"][0][:10], hourly["time"][-1][:10]) != (start, end):
            raise SystemExit(f"{path.name} has other dates than the measurement")
        pairs = zip(hourly["wind_speed_10m"], hourly["wind_speed_100m"], strict=True)
        era = [at_height(a, b, height) for a, b in pairs if a is not None and b is not None]
        rows.append(
            {
                "name": name, "kind": kind, "lat": lat, "lon": lon, "from": start, "to": end,
                "heightM": height, "measuredMs": round(sum(speeds) / len(speeds), 3),
                "era5Ms": round(sum(era) / len(era), 3),
                "keptPct": round(sum(kept) / len(kept), 1), "pdfPage": page,
            }
        )  # fmt: skip
    out = {
        "source": "NREL/TP-5000-71077, 2018",
        "url": "https://docs.nlr.gov/docs/fy18osti/71077.pdf",
        "wind": "ERA5 of Copernicus, through the Open-Meteo archive (CC BY 4.0)",
        "sites": rows,
    }
    OUT.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
    for r in rows:
        print(f"{r['name']:13} measured {r['measuredMs']:.2f}  ERA5 {r['era5Ms']:.2f}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
