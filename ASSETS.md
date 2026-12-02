# Third-party assets

The scenes, robots, people and objects of Robot Daily Exam come from the sources below. All of them are inside the simulator images (`ghcr.io/haochen2115/rde:1201-world` and `:1201-render`). The exam packages and this repository contain none of them. Every asset keeps the license of its source; the licenses and what they mean for using the benchmark are summarised at the end.

## Scenes

| Scene | Source | License |
|---|---|---|
| `home` | [InteriorAgent](https://huggingface.co/datasets/spatialverse/InteriorAgent) (Manycore Tech Inc.), scene `kujiale_0066`, a two-bedroom flat | [InteriorAgent Terms of Use](https://kloudsim-usa-cos.kujiale.com/InteriorAgent/InteriorAgent_Terms_of_Use.pdf): non-commercial research and education |
| `office` | [GRScenes](https://huggingface.co/datasets/InternRobotics/GRScenes) (InternRobotics), commercial scene `MWF4WLIKTIFZIAABAAAAAEA8`, an open-plan office | CC BY-NC-SA 4.0 |
| `hospital` | GRScenes, commercial scene `MWF4WLIKTIFZIAABAAAAABY8`, a ward and an outpatient corridor | CC BY-NC-SA 4.0 |
| `library` | GRScenes, commercial scene `MVSYCXYKTKJ66AABAAAAADI8`, a reading room | CC BY-NC-SA 4.0 |
| `restaurant` | GRScenes, commercial scene `MWF4…ACA8`, a hotpot restaurant | CC BY-NC-SA 4.0 |
| `supermarket` | GRScenes, commercial scene `MWF4WLIKTIFZIAABAAAAACY8`, a supermarket | CC BY-NC-SA 4.0 |

The sky seen through the home's windows is the HDRI [Limpopo Golf Course](https://polyhaven.com/a/limpopo_golf_course) by Dimitrios Savva and Jarod Guest (Poly Haven, CC0).

What was changed: every scene was converted from USD into a MuJoCo collision model and a Blender scene (metres, z up), and its textures were reduced to 1024 pixels. The scanned human figures that come with the scenes are hidden. In the hospital a patch of corridor floor was added and the ward doors are kept open; in the supermarket a strip of floor was added and one aisle was cleared.

## Robots

| Robot | Source | License |
|---|---|---|
| Galaxea R1 Pro | Visual meshes: [BEHAVIOR-1K robot assets](https://huggingface.co/datasets/behavior-1k/omnigibson-robot-assets), `models/r1pro`. Collision meshes: [GalaxeaManipSim](https://github.com/OpenGalaxea/GalaxeaManipSim) | MIT; Apache-2.0 |
| Dexmate Vega-1 | [dexmate-urdf](https://github.com/dexmate-ai/dexmate-urdf) 0.9.0 | Apache-2.0 |
| Unitree G1 with Dex3 hands | Model: [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie), `unitree_g1`. Whole-body controller used for walking and squatting in `nav` mode: [AMO](https://github.com/OpenTeleVision/AMO), its network weights converted to NumPy arrays | BSD-3-Clause (Unitree Robotics); Apache-2.0 |
| Mobile ALOHA | Arms: MuJoCo Menagerie, `aloha` (Trossen Robotics). The mobile base is modelled by us | BSD-3-Clause |
| Franka Mobile | Arm: MuJoCo Menagerie, `franka_emika_panda`. The base and the lift column are modelled by us | Apache-2.0 |

What was changed on the R1 Pro: the metallic value of its materials was lowered so that it does not render black.

## People

The people of every scene are avatars and animations from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT).

| Kind | Used |
|---|---|
| Avatars | `Female_Adult_03`, `Female_Adult_05`, `Male_Adult_09`, `Male_Adult_10`, `Business_Female_01`, `Business_Male_02`, `Chef_Female_01`, `Medical_Female_01`, `Medical_Female_02`, `Medical_Male_01` |
| Animations | walking, standing and looking around, sitting at a table |

## Objects

The 85 things a robot can be asked to handle are scanned or modelled real objects. For physics, each was given a collision shape of at most eight convex pieces.

| Source | License | Objects |
|---|---|---|
| [Google Scanned Objects](https://arxiv.org/abs/2204.11918) (Google Research), as packaged for MuJoCo in [mujoco_scanned_objects](https://github.com/kevinzakka/mujoco_scanned_objects) | CC BY 4.0 | 51 objects: `3M_Vinyl_Tape_Green_1_x_36_yd`, `45oz_RAMEKIN_ASST_DEEP_COLORS`, `ACE_Coffee_Mug_Kristen_16_oz_cup`, `Aroma_Stainless_Steel_Milk_Frother_2_Cup`, `BAGEL_WITH_CHEESE`, `BIA_Porcelain_Ramekin_With_Glazed_Rim_35_45_oz_cup`, `Beta_Glucan`, `Big_Dot_Aqua_Pencil_Case`, `Black_Elderberry_Syrup_54_oz_Gaia_Herbs`, `Cole_Hardware_Mug_Classic_Blue`, `Creatine_Monohydrate`, `Crunch_Girl_Scouts_Candy_Bars_Peanut_Butter_Creme_78_oz_box`, `Diamond_Visions_Scissors_Red`, `Eat_to_Live_The_Amazing_NutrientRich_Program_for_Fast_and_Sustained_Weight_Loss_Revised_Edition_Book`, `Ecoforms_Cup_B4_SAN`, `Google_Cardboard_Original_package`, `HP_Card_Invitation_Kit`, `HeavyDuty_Flashlight`, `Horse_Dreams_Pencil_Case`, `IsoRich_Soy`, `Jansport_School_Backpack_Blue_Streak`, `Jarrow_Glucosamine_Chondroitin_Combination_120_Caps`, `KS_Chocolate_Cube_Box_Assortment_By_Neuhaus_2010_Ounces`, `Kingston_DT4000MR_G2_Management_Ready_USB_64GB`, `Little_Debbie_Chocolate_Cupcakes_8_ct`, `Marc_Anthony_Strictly_Curls_Curl_Envy_Perfect_Curl_Cream_6_fl_oz_bottle`, `Nestle_Nesquik_Chocolate_Powder_Flavored_Milk_Additive_109_Oz_Canister`, `Nestle_Raisinets_Milk_Chocolate_35_oz_992_g`, `Olive_Kids_Game_On_Lunch_Box`, `Olive_Kids_Robots_Pencil_Case`, `Orbit_Bubblemint_Mini_Bottle_6_ct`, `PEPSI_NEXT_CACRV`, `Phillips_Milk_of_Magnesia_Saline_Laxative_Liquid_Original`, `Pinwheel_Pencil_Case`, `Quercetin_500`, `Razer_Abyssus_Ambidextrous_Gaming_Mouse`, `Razer_Taipan_White_Ambidextrous_Gaming_Mouse`, `Room_Essentials_Mug_White_Yellow`, `Swiss_Miss_Hot_Cocoa_KCups_Milk_Chocolate_12_count`, `The_Coffee_Bean_Tea_Leaf_KCup_Packs_Jasmine_Green_Tea_16_count`, `Threshold_Bamboo_Ceramic_Soap_Dish`, `Threshold_Porcelain_Coffee_Mug_All_Over_Bead_White`, `Threshold_Porcelain_Pitcher_White`, `Threshold_Porcelain_Teapot_White`, `Threshold_Ramekin_White_Porcelain`, `Twinlab_100_Whey_Protein_Fuel_Chocolate`, `Utana_5_Porcelain_Ramekin_Large`, `VANS_FIRE_ROASTED_VEGGIE_CRACKERS_GLUTEN_FREE`, `Vans_Cereal_Honey_Nut_Crunch_11_oz_box`, `Victor_Reversible_Bookend`, `Wishbone_Pencil_Case` |
| Google Scanned Objects, changed by us: the book `Eat_to_Live_…_Book` with its cover re-coloured, so that the library's books can be told apart | CC BY 4.0 | `GSO_book_blue`, `GSO_book_green`, `GSO_book_red` |
| [YCB Object and Model Set](https://www.ycbbenchmarks.com/) | CC BY 4.0 | `YCB_001_chips_can` |
| [Poly Haven](https://polyhaven.com/models) models; sets were split into single pieces | CC0 | 30 objects: `PH_all_purpose_cleaner`, `PH_binder_notebook`, `PH_book_encyclopedia_set_01_0`, `PH_book_encyclopedia_set_01_12`, `PH_book_encyclopedia_set_01_13`, `PH_book_encyclopedia_set_01_14`, `PH_book_encyclopedia_set_01_16`, `PH_book_encyclopedia_set_01_3`, `PH_cardboard_box_01`, `PH_croissant`, `PH_hamburger_buns_0`, `PH_jug_01`, `PH_long_life_food_0`, `PH_long_life_food_1`, `PH_long_life_food_2`, `PH_long_life_food_3`, `PH_medical_box`, `PH_modified_thermos`, `PH_multi_cleaner_bottle`, `PH_office_notepads_1`, `PH_office_notepads_2`, `PH_plastic_thermos`, `PH_russian_food_cans_01_0`, `PH_russian_food_cans_01_1`, `PH_tea_set_01_1`, `PH_tea_set_01_5`, `PH_vintage_stapler`, `PH_wine_bottles_01_0`, `PH_wine_bottles_01_1`, `PH_wine_bottles_01_2` |

## Software in the images

| Software | Where | License |
|---|---|---|
| [MuJoCo](https://github.com/google-deepmind/mujoco) 3.5.0 | `1201-world`: physics | Apache-2.0 |
| [Blender](https://www.blender.org/) 5.2.2 LTS | `1201-render`: the robot's colour cameras and the replay videos | GNU GPL, version 3 or later |
| [Codex CLI](https://github.com/openai/codex) 0.170.0 | `1201-agent`: one of the two harnesses | Apache-2.0 |
| [Claude Code](https://github.com/anthropics/claude-code) 2.1.328 | `1201-agent`: the other harness | Proprietary; its use is subject to Anthropic's terms |

The world image also carries three robot-arm models that no exam uses: XLeRobot (Apache-2.0) and, from MuJoCo Menagerie, `trossen_wx250s` (BSD-3-Clause) and `trs_so_arm100` (Apache-2.0).

## What the licenses mean for use

| | |
|---|---|
| Non-commercial research only | GRScenes is CC BY-NC-SA 4.0 and InteriorAgent allows non-commercial research and education only. The simulator images, and every camera image, replay video or figure rendered from the scenes, may be used for non-commercial research and education only |
| Share alike | Images and videos rendered from the five GRScenes scenes are adaptations of GRScenes: they may be shared under CC BY-NC-SA 4.0, with credit to GRScenes |
| Credit | Publications that use the benchmark should cite GRScenes and InteriorAgent, and credit Google Scanned Objects, the YCB set, Microsoft Rocketbox and the robot models' authors as their licenses ask |

If you hold rights in an asset listed here and have a concern about how it is used or distributed, please open an issue in this repository. We will act on it promptly.
