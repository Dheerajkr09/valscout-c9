"""Official VALORANT map coordinate transforms and tactical callouts.

Derived from Riot/VALORANT map telemetry coordinates (`valorant-api.com/v1/maps`)
so GRID raw `(x, y)` world units project accurately onto minimap `[0, 1]` space
and resolve to authentic pro callouts (e.g. `A Main`, `B Site`, `C Garage`).
"""

from __future__ import annotations

import math
from typing import Any

# Each entry: displayIcon URL, minimap transform scalars, and list of callout tuples:
# (superRegionName, regionName, raw_x, raw_y)
MAP_METADATA: dict[str, dict[str, Any]] = {
    "ascent": {
        "uuid": "7eaecc1b-4337-bbf6-6ab9-04b8f06b3319",
        "xMultiplier": 7e-05,
        "yMultiplier": -7e-05,
        "xScalarToAdd": 0.813895,
        "yScalarToAdd": 0.573242,
        "displayIcon": "https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/displayicon.png",
        "callouts": [
            ("A", "Tree", 3980.9, -5938.8),
            ("A", "Lobby", 4489.0, -3014.1),
            ("A", "Main", 5321.6, -4710.1),
            ("A", "Window", 4023.0, -8180.7),
            ("A", "Site", 6153.6, -6626.2),
            ("Attacker Side", "Spawn", 60.0, 50.0),
            ("B", "Lobby", -1490.6, -1390.0),
            ("B", "Main", -1983.7, -5840.8),
            ("B", "Boat House", -4484.8, -7763.4),
            ("Mid", "Bottom", 1122.2, -5951.7),
            ("B", "Site", -2344.1, -7548.5),
            ("Mid", "Catwalk", 2315.8, -4127.3),
            ("Mid", "Cubby", 3387.3, -5129.8),
            ("Defender Side", "Spawn", 1995.2, -9744.9),
            ("A", "Garden", 3773.7, -7551.4),
            ("Mid", "Market", 1089.1, -7363.2),
            ("Mid", "Courtyard", 1222.7, -4586.6),
            ("Mid", "Link", -632.1, -4280.3),
            ("Mid", "Pizza", 1801.6, -7262.2),
            ("A", "Rafters", 6129.9, -8210.0),
            ("Mid", "Top", 2753.9, -2129.6),
            ("A", "Wine", 7358.7, -4689.3),
        ],
    },
    "split": {
        "uuid": "d960549e-485c-e861-8d71-aa9d1aed12a2",
        "xMultiplier": 7.8e-05,
        "yMultiplier": -7.8e-05,
        "xScalarToAdd": 0.842188,
        "yScalarToAdd": 0.697578,
        "displayIcon": "https://media.valorant-api.com/maps/d960549e-485c-e861-8d71-aa9d1aed12a2/displayicon.png",
        "callouts": [
            ("A", "Back", 7345.0, -7858.0),
            ("A", "Lobby", 6814.2, -2457.7),
            ("A", "Main", 6280.0, -4492.8),
            ("A", "Rafters", 5434.7, -6258.4),
            ("A", "Ramps", 4330.0, -4750.0),
            ("A", "Screens", 5648.7, -8868.6),
            ("A", "Sewer", 4862.6, -2367.3),
            ("A", "Site", 6588.7, -6761.1),
            ("A", "Tower", 4636.8, -6748.2),
            ("Attacker Side", "Spawn", 1902.0, 59.6),
            ("B", "Alley", -1158.0, -8066.3),
            ("B", "Back", -3107.2, -7417.3),
            ("B", "Link", -27.7, -2369.8),
            ("B", "Garage", -2190.8, -3848.0),
            ("B", "Rafters", -637.1, -6070.6),
            ("B", "Site", -2167.2, -6264.8),
            ("B", "Stairs", 1061.5, -6761.0),
            ("B", "Tower", 168.9, -5290.2),
            ("B", "Lobby", -1271.6, -1983.6),
            ("Defender Side", "Spawn", 2142.4, -8965.0),
            ("Mid", "Bottom", 1922.7, -2899.5),
            ("Mid", "Mail", 1155.3, -4808.6),
            ("Mid", "Top", 2022.0, -4596.9),
            ("Mid", "Vent", 3155.2, -5338.5),
        ],
    },
    "fracture": {
        "uuid": "b529448b-4d60-346e-e89e-00a4c527a405",
        "xMultiplier": 7.8e-05,
        "yMultiplier": -7.8e-05,
        "xScalarToAdd": 0.556952,
        "yScalarToAdd": 1.155886,
        "displayIcon": "https://media.valorant-api.com/maps/b529448b-4d60-346e-e89e-00a4c527a405/displayicon.png",
        "callouts": [
            ("Attacker Side", "Bridge", 13204.0, -756.0),
            ("B", "Bench", 11473.0, -2897.0),
            ("B", "Arcade", 10181.0, -4179.0),
            ("B", "Tower", 9155.0, -5601.0),
            ("B", "Site", 8178.0, -5942.0),
            ("B", "Generator", 8362.0, -3380.0),
            ("B", "Link", 9198.0, -2741.0),
            ("B", "Canteen", 7111.0, -3138.0),
            ("A", "Link", 8578.0, 1302.0),
            ("Defender Side", "Spawn", 9156.0, -677.0),
            ("B", "Main", 5967.0, -5343.0),
            ("B", "Tree", 4965.0, -4109.0),
            ("B", "Tunnel", 7402.0, -4058.0),
            ("A", "Hall", 5063.5, 2057.7),
            ("A", "Door", 5807.9, 1940.5),
            ("A", "Rope", 6638.8, 1052.6),
            ("A", "Main", 5878.8, 3451.0),
            ("A", "Site", 8125.8, 3373.8),
            ("A", "Drop", 9306.8, 2826.2),
            ("A", "Dish", 11296.7, 1391.7),
            ("A", "Gate", 12962.0, 1565.0),
            ("Attacker Side", "Spawn", 4345.6, -948.5),
        ],
    },
    "bind": {
        "uuid": "2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba",
        "xMultiplier": 5.9e-05,
        "yMultiplier": -5.9e-05,
        "xScalarToAdd": 0.576941,
        "yScalarToAdd": 0.967566,
        "displayIcon": "https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/displayicon.png",
        "callouts": [
            ("A", "Exit", 7550.4, 5874.5),
            ("A", "Link", 6365.6, -1007.0),
            ("A", "Lobby", 6113.2, 3158.8),
            ("A", "Short", 7983.3, 804.0),
            ("A", "Site", 10747.9, 2664.4),
            ("A", "Teleporter", 9432.3, 489.9),
            ("Attacker Side", "Spawn", 161.6, 77.5),
            ("B", "Exit", 8921.4, -1763.2),
            ("B", "Hall", 12981.9, -4941.8),
            ("B", "Link", 6361.6, -2621.2),
            ("B", "Fountain", 5737.1, -5390.4),
            ("B", "Long", 7666.7, -6512.8),
            ("B", "Short", 7424.1, -3056.5),
            ("B", "Site", 11108.1, -4831.5),
            ("B", "Teleporter", 9027.8, -7223.8),
            ("B", "Window", 8826.8, -4309.4),
            ("A", "Bath", 9106.5, 4449.7),
            ("Attacker Side", "Cave", 3920.4, 256.9),
            ("A", "Cubby", 8605.2, 174.9),
            ("Defender Side", "Spawn", 14641.9, -1017.7),
            ("B", "Elbow", 11212.9, -7095.3),
            ("B", "Garden", 9144.1, -5598.1),
            ("A", "Lamps", 10649.5, 79.9),
            ("A", "Tower", 12872.6, 2556.8),
        ],
    },
    "breeze": {
        "uuid": "2fb9a4fd-47b8-4e7d-a969-74b4046ebd53",
        "xMultiplier": 7e-05,
        "yMultiplier": -7e-05,
        "xScalarToAdd": 0.465123,
        "yScalarToAdd": 0.833078,
        "displayIcon": "https://media.valorant-api.com/maps/2fb9a4fd-47b8-4e7d-a969-74b4046ebd53/displayicon.png",
        "callouts": [
            ("Mid", "Hall", 4256.6, 2491.0),
            ("A", "Bridge", 8400.0, 3525.0),
            ("Defender Side", "Spawn", 8900.0, 3525.0),
            ("Defender Side", "Arches", 9400.0, -1300.0),
            ("Mid", "Wood Doors", 4825.0, 2550.0),
            ("Mid", "Pillar", 4175.0, 475.0),
            ("Mid", "Top", 6175.0, 525.0),
            ("Mid", "Nest", 8650.0, 275.0),
            ("B", "Window", 2225.0, -4175.0),
            ("B", "Main", 3550.0, -4450.0),
            ("B", "Elbow", 4675.0, -2900.0),
            ("B", "Site", 6450.0, -5650.0),
            ("B", "Tunnel", 6450.0, -1450.0),
            ("A", "Ramp", 7300.0, 2725.0),
            ("B", "Back", 7550.0, -5675.0),
            ("B", "Wall", 8550.0, -3000.0),
            ("Mid", "Cannon", 2900.0, -1850.0),
            ("Mid", "Bottom", 1575.0, 475.0),
            ("A", "Lobby", -1250.0, 3400.0),
            ("A", "Shop", 2150.0, 4250.0),
            ("A", "Site", 4825.0, 6325.0),
            ("A", "Pyramids", 5200.0, 5450.0),
            ("Attacker Side", "Spawn", -575.0, -450.0),
        ],
    },
    "abyss": {
        "uuid": "224b0a95-48b9-f703-1bd8-67aca101a61f",
        "xMultiplier": 8.1e-05,
        "yMultiplier": -8.1e-05,
        "xScalarToAdd": 0.5,
        "yScalarToAdd": 0.5,
        "displayIcon": "https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/displayicon.png",
        "callouts": [
            ("A", "Bridge", 5700.0, -375.0),
            ("A", "Link", 2800.0, -2450.0),
            ("A", "Lobby", 3250.0, 3400.0),
            ("A", "Main", 3800.0, 1650.0),
            ("A", "Site", 4300.0, -200.0),
            ("Attacker Side", "Spawn", 950.0, 4950.0),
            ("A", "Tower", 3025.0, -125.0),
            ("Mid", "Bend", -1700.0, 1075.0),
            ("B", "Link", -2000.0, -2350.0),
            ("B", "Lobby", -3650.0, 4025.0),
            ("B", "Main", -4450.0, 1525.0),
            ("B", "Nest", -4975.0, 2150.0),
            ("Mid", "Bottom", -400.0, 575.0),
            ("B", "Site", -4425.0, -1175.0),
            ("Mid", "Catwalk", 600.0, 525.0),
            ("B", "Danger", -5850.0, 700.0),
            ("Defender Side", "Spawn", 950.0, -5275.0),
            ("Mid", "Library", -325.0, -600.0),
            ("A", "Secret", 3775.0, -3850.0),
            ("A", "Security", 4900.0, -2975.0),
            ("Mid", "Top", 775.0, -2375.0),
            ("B", "Tower", -3925.0, -2500.0),
            ("A", "Vent", 1700.0, -325.0),
        ],
    },
    "lotus": {
        "uuid": "2fe4ed3a-450a-948b-6d6b-e89a78e680a9",
        "xMultiplier": 7.2e-05,
        "yMultiplier": -7.2e-05,
        "xScalarToAdd": 0.454789,
        "yScalarToAdd": 0.917752,
        "displayIcon": "https://media.valorant-api.com/maps/2fe4ed3a-450a-948b-6d6b-e89a78e680a9/displayicon.png",
        "callouts": [
            ("A", "Top", 9260.3, 5045.6),
            ("A", "Drop", 9516.4, 6092.9),
            ("A", "Site", 7735.5, 5557.3),
            ("A", "Hut", 7917.5, 5557.3),
            ("A", "Tree", 6149.5, 5557.3),
            ("A", "Door", 5608.8, 5203.9),
            ("A", "Main", 5288.3, 4159.8),
            ("A", "Rubble", 4401.1, 4918.2),
            ("A", "Root", 4401.1, 3294.2),
            ("A", "Lobby", 2686.0, 2927.2),
            ("C", "Lobby", 1403.6, -1576.6),
            ("B", "Pillars", 3565.4, 668.2),
            ("B", "Main", 4876.8, -47.9),
            ("C", "Door", 4818.7, -1752.8),
            ("B", "Site", 6368.0, 668.2),
            ("A", "Link", 6011.1, 2087.7),
            ("B", "Upper", 7682.9, 1517.4),
            ("C", "Waterfall", 6719.8, -1994.3),
            ("C", "Link", 7504.1, -1377.9),
            ("A", "Stairs", 8257.9, 3860.9),
            ("C", "Mound", 3863.7, -1576.6),
            ("C", "Main", 5311.3, -3148.2),
            ("C", "Bend", 5657.5, -5281.4),
            ("C", "Site", 6676.7, -4265.9),
            ("C", "Hall", 7902.1, -4265.9),
            ("C", "Gravel", 8936.9, -1752.3),
            ("Defender Side", "Spawn", 9686.8, 1697.8),
            ("Attacker Side", "Spawn", 1401.3, 777.3),
        ],
    },
    "sunset": {
        "uuid": "92584fbe-486a-b1b2-9faa-39b0f486b498",
        "xMultiplier": 7.8e-05,
        "yMultiplier": -7.8e-05,
        "xScalarToAdd": 0.5,
        "yScalarToAdd": 0.515625,
        "displayIcon": "https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/displayicon.png",
        "callouts": [
            ("B", "Boba", 2200.0, -4800.0),
            ("Mid", "Tiles", -1800.0, 400.0),
            ("B", "Market", -200.0, -3400.0),
            ("B", "Site", -600.0, -5850.0),
            ("B", "Main", -2000.0, -5650.0),
            ("B", "Lobby", -3400.0, -2600.0),
            ("Mid", "Bottom", -1800.0, -2025.0),
            ("Mid", "Courtyard", -600.0, -1200.0),
            ("A", "Lobby", -1800.0, 2000.0),
            ("A", "Main", -400.0, 2200.0),
            ("A", "Link", 2200.0, 3000.0),
            ("A", "Site", 1000.0, 3200.0),
            ("A", "Elbow", 200.0, 4200.0),
            ("A", "Alley", 3400.0, 3600.0),
            ("Defender Side", "Spawn", 3805.5, -1989.1),
            ("Mid", "Top", 2000.0, -2000.0),
            ("Attacker Side", "Spawn", -6025.0, -400.0),
        ],
    },
    "pearl": {
        "uuid": "fd267378-4d1d-484f-ff52-77821ed10dc2",
        "xMultiplier": 7.8e-05,
        "yMultiplier": -7.8e-05,
        "xScalarToAdd": 0.480469,
        "yScalarToAdd": 0.916016,
        "displayIcon": "https://media.valorant-api.com/maps/fd267378-4d1d-484f-ff52-77821ed10dc2/displayicon.png",
        "callouts": [
            ("B", "Hall", 7495.6, -4954.1),
            ("Mid", "Doors", 4701.2, 597.2),
            ("Mid", "Connector", 6047.0, 1800.0),
            ("Defender Side", "Water", 7808.0, 1800.0),
            ("Defender Side", "Spawn", 11092.5, 378.8),
            ("A", "Flowers", 9264.0, 2507.3),
            ("A", "Secret", 10458.1, 3831.5),
            ("A", "Dugout", 7660.7, 5854.1),
            ("A", "Site", 6613.8, 5569.5),
            ("Defender Side", "Records", 8973.2, -1470.3),
            ("Mid", "Top", 2075.0, 725.0),
            ("B", "Tunnel", 8973.2, -2155.1),
            ("B", "Tower", 8533.4, -2851.4),
            ("A", "Main", 6368.6, 3825.0),
            ("A", "Restaurant", 4430.5, 2813.1),
            ("B", "Link", 4503.4, -591.6),
            ("A", "Art", 4562.0, 3406.9),
            ("A", "Link", 6055.2, 3782.7),
            ("Mid", "Plaza", 2750.0, -325.0),
            ("Mid", "Shops", 800.0, -1450.0),
            ("B", "Club", 800.0, -1450.0),
            ("B", "Ramp", 1750.0, -3800.0),
            ("B", "Main", 4050.0, -4375.0),
            ("B", "Site", 5800.0, -2850.0),
            ("B", "Screen", 6260.4, -5000.9),
            ("Attacker Side", "Spawn", -550.0, -600.0),
        ],
    },
    "summit": {
        "uuid": "756da597-416b-c0f2-f47b-afbdf28670bc",
        "xMultiplier": 7.5e-05,
        "yMultiplier": -7.5e-05,
        "xScalarToAdd": 0.047401,
        "yScalarToAdd": 0.978891,
        "displayIcon": "https://media.valorant-api.com/maps/756da597-416b-c0f2-f47b-afbdf28670bc/displayicon.png",
        "callouts": [
            ("Mid", "Bottom", 7500.0, 5825.0),
            ("Mid", "Top", 4025.0, 6525.0),
            ("A", "Lobby", 3175.0, 8625.0),
            ("A", "Main", 5500.0, 8625.0),
            ("A", "Garden", 7675.0, 9925.0),
            ("A", "Site", 7675.0, 11600.0),
            ("A", "Art", 9525.0, 9925.0),
            ("A", "Cave", 9525.0, 12125.0),
            ("A", "Hall", 9525.0, 8600.0),
            ("A", "Link", 8250.0, 8050.0),
            ("B", "Lobby", 5125.0, 3225.0),
            ("Defender Side", "Spawn", 12075.0, 6175.0),
            ("Mid", "Window", 8700.0, 5825.0),
            ("B", "Gym", 10525.0, 3100.0),
            ("B", "Trophy", 9075.0, 3675.0),
            ("B", "Tower", 10175.0, 1450.0),
            ("B", "Drop", 9850.0, 75.0),
            ("B", "Site", 8550.0, 1375.0),
            ("B", "Link", 7500.0, 3775.0),
            ("Mid", "Fountain", 5675.0, 6175.0),
            ("Mid", "Bend", 6475.0, 7850.0),
            ("Mid", "Tiles", 4960.9, 4233.6),
            ("B", "Main", 6500.0, 1850.0),
            ("Attacker Side", "Spawn", 1100.0, -100.0),
        ],
    },
    "icebox": {
        "uuid": "e2ad5c54-4114-a870-9641-8ea21279579a",
        "xMultiplier": 7.2e-05,
        "yMultiplier": -7.2e-05,
        "xScalarToAdd": 0.460214,
        "yScalarToAdd": 0.304687,
        "displayIcon": "https://media.valorant-api.com/maps/e2ad5c54-4114-a870-9641-8ea21279579a/displayicon.png",
        "callouts": [
            ("B", "Garage", -1250.0, -1425.0),
            ("A", "Belt", -7200.0, -850.0),
            ("A", "Nest", -6650.0, 900.0),
            ("A", "Pipes", -6150.0, 450.0),
            ("A", "Rafters", -6450.0, 4250.0),
            ("A", "Screen", -5100.0, 3325.0),
            ("A", "Site", -6400.0, 3200.0),
            ("Attacker Side", "Spawn", -3925.0, -4450.0),
            ("B", "Yellow", 2050.0, -25.0),
            ("B", "Back", 251.0, 4269.0),
            ("B", "Cubby", 1050.0, -975.0),
            ("B", "Green", -450.0, -700.0),
            ("B", "Hall", 300.0, 3050.0),
            ("B", "Hut", -1425.0, 4400.0),
            ("B", "Kitchen", -2221.4, 3403.6),
            ("B", "Orange", -632.0, 1700.0),
            ("B", "Site", 1725.0, 2575.0),
            ("B", "Snowman", 2250.0, 3960.3),
            ("B", "Snow Pile", -1775.0, 2500.0),
            ("B", "Tube", -2300.0, 1275.0),
            ("Defender Side", "Spawn", -3750.0, 7075.0),
            ("Mid", "Blue", -2825.0, 975.0),
            ("Mid", "Boiler", -3375.0, 2925.0),
            ("Mid", "Pallet", -4450.0, 1775.0),
            ("B", "Fence", 363.0, 3595.0),
        ],
    },
    "corrode": {
        "uuid": "1c18ab1f-420d-0d8b-71d0-77ad3c439115",
        "xMultiplier": 7e-05,
        "yMultiplier": -7e-05,
        "xScalarToAdd": 0.526158,
        "yScalarToAdd": 0.5,
        "displayIcon": "https://media.valorant-api.com/maps/1c18ab1f-420d-0d8b-71d0-77ad3c439115/displayicon.png",
        "callouts": [
            ("A", "Crane", 4236.1, -4045.0),
            ("A", "Elbow", 5583.3, -2074.5),
            ("A", "Link", 1783.3, -1049.5),
            ("A", "Lobby", 4333.3, 2600.5),
            ("A", "Main", 5933.3, 1225.5),
            ("A", "Pocket", 5583.3, -799.5),
            ("A", "Site", 3458.3, -1824.5),
            ("Attacker Side", "Spawn", -25.0, 5675.0),
            ("A", "Yard", 4333.3, -799.5),
            ("B", "Arch", -3098.6, -4399.5),
            ("B", "Elbow", -5591.7, -2924.5),
            ("B", "Link", -1291.7, -1824.5),
            ("B", "Lobby", -1666.7, 2775.5),
            ("B", "Main", -2716.7, 750.5),
            ("Mid", "Bottom", 133.3, 175.5),
            ("B", "Site", -2716.7, -1174.5),
            ("B", "Tower", -3516.7, -2924.5),
            ("Defender Side", "Spawn", 8.3, -5749.5),
            ("Mid", "Stairs", 133.3, -1474.5),
            ("Mid", "Window", 133.3, -3099.5),
            ("Mid", "Top", 133.3, -1824.5),
        ],
    },
    "haven": {
        "uuid": "2bee0dc9-4ffe-519b-1cbd-7fbe763a6047",
        "xMultiplier": 7.5e-05,
        "yMultiplier": -7.5e-05,
        "xScalarToAdd": 1.09345,
        "yScalarToAdd": 0.642728,
        "displayIcon": "https://media.valorant-api.com/maps/2bee0dc9-4ffe-519b-1cbd-7fbe763a6047/displayicon.png",
        "callouts": [
            ("A", "Garden", 3100.3, -4683.6),
            ("A", "Link", 4244.4, -10715.7),
            ("A", "Lobby", 3438.5, -6260.4),
            ("A", "Long", 6209.7, -6901.1),
            ("A", "Sewer", 3452.9, -7915.7),
            ("A", "Site", 6309.3, -9225.7),
            ("Attacker Side", "Spawn", 1741.8, -2642.8),
            ("B", "Back", 1966.2, -10664.8),
            ("B", "Site", 1884.7, -9231.3),
            ("C", "Link", -87.8, -10004.4),
            ("C", "Lobby", -1642.2, -5720.3),
            ("C", "Long", -3356.8, -5990.9),
            ("C", "Garage", 180.1, -7999.6),
            ("C", "Window", -10.1, -8993.2),
            ("C", "Site", -2378.1, -9010.6),
            ("C", "Cubby", -2119.8, -6561.6),
            ("Defender Side", "Spawn", 2946.3, -12714.7),
            ("Mid", "Doors", 151.1, -6262.9),
            ("Mid", "Courtyard", 1822.1, -6712.7),
            ("Mid", "Window", 1950.2, -5567.9),
            ("A", "Tower", 6721.4, -10472.5),
        ],
    },
}


def format_callout_name(super_region: str, region: str) -> str:
    """Format `(superRegionName, regionName)` into clean VALORANT tactical callouts."""
    sr = super_region.strip()
    rg = region.strip()
    if sr in ("Attacker Side", "Defender Side"):
        if rg == "Spawn":
            return f"{sr.split()[0]} Spawn"
        return f"{sr.split()[0]} {rg}"
    return f"{sr} {rg}"


def world_to_minimap(
    map_name: str, raw_x: float | None, raw_y: float | None
) -> tuple[float | None, float | None]:
    """Project raw GRID `(x, y)` coordinates onto official `[0, 1]` minimap space.

    Riot's top-down minimap images map game Y -> screen X and game X -> screen Y
    using `(xMultiplier, xScalarToAdd, yMultiplier, yScalarToAdd)`, where `(0, 0)`
    is top-left and `(1, 1)` is bottom-right.
    """
    if raw_x is None or raw_y is None:
        return None, None
    meta = MAP_METADATA.get((map_name or "").lower())
    if not meta:
        return None, None
    mx = raw_y * meta["xMultiplier"] + meta["xScalarToAdd"]
    my = raw_x * meta["yMultiplier"] + meta["yScalarToAdd"]
    mx = max(0.0, min(1.0, mx))
    my = max(0.0, min(1.0, my))
    return round(mx, 4), round(my, 4)


def world_vector_to_minimap(
    map_name: str, vx: float | None, vy: float | None
) -> tuple[float | None, float | None]:
    """Transform a 2D aim direction vector into top-down minimap axes `(mvx, mvy)`."""
    if vx is None or vy is None:
        return None, None
    meta = MAP_METADATA.get((map_name or "").lower())
    if not meta:
        return None, None
    sx = 1.0 if meta["xMultiplier"] >= 0 else -1.0
    sy = 1.0 if meta["yMultiplier"] >= 0 else -1.0
    mvx = vy * sx
    mvy = vx * sy
    mag = math.hypot(mvx, mvy)
    if mag <= 1e-6:
        return None, None
    return round(mvx / mag, 3), round(mvy / mag, 3)


def resolve_callout(
    map_name: str, raw_x: float | None, raw_y: float | None
) -> tuple[str, str] | None:
    """Return `(full_callout, super_region)` for the closest official map callout."""
    if raw_x is None or raw_y is None:
        return None
    meta = MAP_METADATA.get((map_name or "").lower())
    if not meta:
        return None
    best = None
    best_dist = float("inf")
    for sr, rg, cx, cy in meta["callouts"]:
        d = (raw_x - cx) ** 2 + (raw_y - cy) ** 2
        if d < best_dist:
            best_dist = d
            best = (format_callout_name(sr, rg), sr)
    return best


def get_map_landmarks(map_name: str) -> dict[str, Any] | None:
    """Return minimap displayIcon URL and projected landmarks (`Sites`, `Mid`, `Spawns`) for UI."""
    meta = MAP_METADATA.get((map_name or "").lower())
    if not meta:
        return None
    landmarks = []
    for sr, rg, cx, cy in meta["callouts"]:
        mx, my = world_to_minimap(map_name, cx, cy)
        is_key = rg in ("Site", "Spawn") or (sr == "Mid" and rg in ("Top", "Courtyard", "Plaza", "Bottom", "Vent"))
        landmarks.append(
            {
                "label": format_callout_name(sr, rg),
                "super_region": sr,
                "region": rg,
                "mx": mx,
                "my": my,
                "is_primary": is_key,
            }
        )
    return {
        "map_name": map_name.lower(),
        "display_icon": meta["displayIcon"],
        "landmarks": landmarks,
    }
