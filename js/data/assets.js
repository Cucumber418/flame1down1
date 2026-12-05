/* ==========================================================
 * 图片路径表
 * 代码里用 SPRITES[id]、BG[key] 等取图片地址。新增图片：把文件放进对应文件夹，再在这里加一行。
 * ========================================================== */

// 精灵立绘（最终形态）  →  images/sprites/
var SPRITES = {
  "glen": "images/sprites/glen.png",
  "barlow": "images/sprites/barlow.png",
  "bali": "images/sprites/bali.png",
  "clementi": "images/sprites/clementi.png",
  "fate": "images/sprites/fate.png",
  "dragon": "images/sprites/dragon.png",
  "leaf": "images/sprites/leaf.webp",
  "gorgon": "images/sprites/gorgon_v2.webp",
  "squid": "images/sprites/squid.webp",
  "wind": "images/sprites/wind.webp",
  "pluto": "images/sprites/pluto.png",
  "pede": "images/sprites/pede.webp",
  "tagore": "images/sprites/tagore_v2.webp",
  "hauris": "images/sprites/hauris.webp",
  "faraday": "images/sprites/faraday.webp",
  "moon": "images/sprites/moon_v2.webp",
  "frost": "images/sprites/frost.png",
  "wild": "images/sprites/wild_v2.webp",
  "hephaestus": "images/sprites/hephaestus.webp",
  "leigong": "images/sprites/leigong.webp",
  "inkarm": "images/sprites/inkarm.png",
  "barren": "images/sprites/barren_v2.webp",
  "mush": "images/sprites/mush.webp",
  "kaleo": "images/sprites/kaleo.webp",
  "siren": "images/sprites/siren.webp",
  "bone": "images/sprites/bone.png",
  "aegis": "images/sprites/aegis_frame.svg",
  "leafcat": "images/sprites/leafcat.webp",
  "phantom": "images/sprites/phantom_v2.webp",
  "shroom": "images/sprites/shroom.webp",
  "firemouse": "images/sprites/firemouse.webp",
  "leibniz": "images/sprites/leibniz.webp",
  "tiago": "images/sprites/tiago.webp",
  "leiming": "images/sprites/leiming.webp",
  "odo": "images/sprites/odo.webp",
  "turkey": "images/sprites/turkey.webp",
  "dummy": "images/sprites/dummy.svg",
  "rosette": "images/sprites/rosette.webp?v=2",   // 第二章剧情限定的玫瑰星云
  "plantbomb": "images/sprites/plantbomb.webp"   // 第八段 Bttp 的炸弹（剧情木桩用，不是精灵）
};

// 手绘原画扫描  →  images/lineart/
var LINEART = {
  "dragon": "images/lineart/dragon.png",
  "leaf": "images/lineart/leaf.png",
  "gorgon": "images/lineart/gorgon.png",
  "squid": "images/lineart/squid.png",
  "wind": "images/lineart/wind.png",
  "pluto": "images/lineart/pluto.png",
  "tagore": "images/lineart/tagore.png",
  "hauris": "images/lineart/hauris.png",
  "frost": "images/lineart/frost.png",
  "leigong": "images/lineart/leigong.png",
  "inkarm": "images/lineart/inkarm.png",
  "barren": "images/lineart/barren.png",
  "mush": "images/lineart/mush.png",
  "siren": "images/lineart/siren.png",
  "bone": "images/lineart/bone.png",
  "aegis": "images/lineart/aegis.png"
};

// 进化前形态立绘（_s1 一阶，_s2 二阶）  →  images/pre_sprites/
var PRE_SPRITES = {
  "glen_s1": "images/pre_sprites/glen_s1_frame.svg",
  "barlow_s1": "images/pre_sprites/barlow_s1.png",
  "barlow_s2": "images/pre_sprites/barlow_s2.png",
  "clementi_s1": "images/pre_sprites/clementi_s1.png",
  "fate_s1": "images/pre_sprites/fate_s1.png",
  "fate_s2": "images/pre_sprites/fate_s2.png",
  "bali_s1": "images/pre_sprites/bali_s1.png",
  "bali_s2": "images/pre_sprites/bali_s2.png",
  "dragon_s1": "images/pre_sprites/dragon_s1.png",
  "dragon_s2": "images/pre_sprites/dragon_s2.png",
  "leaf_s1": "images/pre_sprites/leaf_s1.webp",
  "leaf_s2": "images/pre_sprites/leaf_s2.webp",
  "gorgon_s1": "images/pre_sprites/gorgon_s1.webp",
  "gorgon_s2": "images/pre_sprites/gorgon_s2_v2.webp",
  "squid_s1": "images/pre_sprites/squid_s1_v2.webp",
  "squid_s2": "images/pre_sprites/squid_s2_v2.webp",
  "wind_s1": "images/pre_sprites/wind_s1.webp",
  "wind_s2": "images/pre_sprites/wind_s2.webp",
  "pluto_s1": "images/pre_sprites/pluto_s1.png",
  "pluto_s2": "images/pre_sprites/pluto_s2.png",
  "pede_s1": "images/pre_sprites/pede_s1.webp",
  "pede_s2": "images/pre_sprites/pede_s2.webp",
  "tagore_s1": "images/pre_sprites/tagore_s1.png",
  "tagore_s2": "images/pre_sprites/tagore_s2.webp",
  "hauris_s1": "images/pre_sprites/hauris_s1.webp",
  "hauris_s2": "images/pre_sprites/hauris_s2.webp",
  "faraday_s1": "images/pre_sprites/faraday_s1.webp",
  "faraday_s2": "images/pre_sprites/faraday_s2.webp",
  "moon_s1": "images/pre_sprites/moon_s1.webp",
  "frost_s1": "images/pre_sprites/frost_s1.png",
  "frost_s2": "images/pre_sprites/frost_s2.png",
  "wild_s1": "images/pre_sprites/wild_s1_v2.webp",
  "wild_s2": "images/pre_sprites/wild_s2_v2.webp",
  "hephaestus_s1": "images/pre_sprites/hephaestus_s1.webp",
  "hephaestus_s2": "images/pre_sprites/hephaestus_s2.webp",
  "leigong_s1": "images/pre_sprites/leigong_s1.webp",
  "leigong_s2": "images/pre_sprites/leigong_s2.webp",
  "inkarm_s1": "images/pre_sprites/inkarm_s1.png",
  "barren_s1": "images/pre_sprites/barren_s1.png",
  "mush_s1": "images/pre_sprites/mush_s1.webp",
  "mush_s2": "images/pre_sprites/mush_s2.webp",
  "kaleo_s1": "images/pre_sprites/kaleo_s1.webp",
  "kaleo_s2": "images/pre_sprites/kaleo_s2.webp",
  "siren_s1": "images/pre_sprites/siren_s1.webp",
  "siren_s2": "images/pre_sprites/siren_s2.webp",
  "bone_s1": "images/pre_sprites/bone_s1.png",
  "bone_s2": "images/pre_sprites/bone_s2.png",
  "aegis_s1": "images/pre_sprites/aegis_s1_frame.svg",
  "leafcat_s1": "images/pre_sprites/leafcat_s1_v3.webp",
  "leafcat_s2": "images/pre_sprites/leafcat_s2.svg",
  "phantom_s1": "images/pre_sprites/phantom_s1_v2.webp",
  "shroom_s1": "images/pre_sprites/shroom_s1.webp",
  "firemouse_s1": "images/pre_sprites/firemouse_s1.webp",
  "leibniz_s1": "images/pre_sprites/leibniz_s1.webp",
  "tiago_s1": "images/pre_sprites/tiago_s1.webp",
  "leibniz_s2": "images/pre_sprites/leibniz_s2.webp",
  "leiming_s1": "images/pre_sprites/leiming_s1.webp",
  "odo_s1": "images/pre_sprites/odo_s1.webp",
  "shroom_s2": "images/pre_sprites/shroom_s2.webp",
  "turkey_s1": "images/pre_sprites/turkey_s1_v2.webp",
  "turkey_s2": "images/pre_sprites/turkey_s2_v2.webp"
};

// 剧情、探索、对战背景  →  images/backgrounds/
var BG = {
  "rankArena": "images/backgrounds/rank_arena_hd.webp",
  "hl_highland": "images/backgrounds/hl_highland.png",
  "hl_wonderland": "images/backgrounds/hl_wonderland.png",
  "hl_castle": "images/backgrounds/hl_castle_v2.png",
  "hl_cabin": "images/backgrounds/hl_cabin_v2.png",
  "hl_shop": "images/backgrounds/hl_shop_v2.png",
  "school": "images/backgrounds/school.jpg",
  "gate": "images/backgrounds/gate.jpg",
  "flag": "images/backgrounds/flag.jpg",
  "paifang": "images/backgrounds/paifang.jpg",
  "hall": "images/backgrounds/hall.jpg",
  "field": "images/backgrounds/field.jpg",
  "garden": "images/backgrounds/garden.jpg",
  "aerial": "images/backgrounds/aerial.jpg",
  "qiyi": "images/backgrounds/qiyi.jpg",
  "street": "images/backgrounds/street.jpg",
  "bridge": "images/backgrounds/bridge.jpg",
  "desert": "images/backgrounds/desert.jpg",
  "jslc": "images/backgrounds/jslc.jpg",
  "tower": "images/backgrounds/tower.jpg",
  "launch": "images/backgrounds/launch.jpg",
  "orbit": "images/backgrounds/orbit.jpg",
  "xiaogan": "images/backgrounds/xiaogan.jpg?v=2",
  "cabin_p": "images/backgrounds/cabin_p.jpg",
  "greenhouse_p": "images/backgrounds/greenhouse_p.jpg",
  "pp_lake": "images/backgrounds/pp_lake.jpg",
  "kb_dock": "images/backgrounds/kb_dock.jpg",
  "wh_ice": "images/backgrounds/wh_ice.jpg?v=2",
  "wh_snow": "images/backgrounds/wh_snow.jpg?v=2", "wh_deep": "images/backgrounds/wh_deep.jpg?v=2", "fl_meadow_snow": "images/backgrounds/fl_meadow_snow.jpg",   // 2026-11-01：白之星冰原、冰窟；梦里下雪的草甸
  "kb_isle": "images/backgrounds/kb_isle.jpg",
  "black": "images/backgrounds/black.jpg",
  "kb_shore": "images/backgrounds/kb_shore.jpg",
  "kb_dusk": "images/backgrounds/kb_dusk.jpg",
  "kb_wave": "images/backgrounds/kb_wave.jpg",
  "kb_lookup": "images/backgrounds/kb_lookup.jpg",
  "kb_shoal": "images/backgrounds/kb_shoal.jpg",
  "kb_temple": "images/backgrounds/kb_temple.jpg?v=2",
  "kb_floor": "images/backgrounds/kb_floor.jpg",
  "kb_abyss": "images/backgrounds/kb_abyss.jpg",
  "lt_field": "images/backgrounds/lt_field.jpg",   // 2026-10-26 莱汀陨石带
  "lt_jupiter": "images/backgrounds/lt_jupiter.jpg",
  "earth_world": "images/backgrounds/earth_world.webp",
  "wuchang_city_map": "images/backgrounds/wuchang_city_map.webp",
  "jiuquan_city_map": "images/backgrounds/jiuquan_city_map.webp",
  "rome_colosseum": "images/backgrounds/rome_colosseum.webp",
  "rome_court": "images/backgrounds/rome_court.webp",
  "rome_forum": "images/backgrounds/rome_forum.webp",
  "rome_vittorio_bridge": "images/backgrounds/rome_vittorio_bridge.webp",
  "rome_city_overlook": "images/backgrounds/rome_city_overlook.webp",
  "rome_city_map": "images/backgrounds/rome_city_map.webp",
  "edinburgh_city_map": "images/backgrounds/edinburgh_city_map.webp",
  "edinburgh_princes_street": "images/backgrounds/edinburgh_princes_street.webp",
  "edinburgh_waverley": "images/backgrounds/edinburgh_waverley.webp",
  "edinburgh_docks": "images/backgrounds/edinburgh_docks.webp",
  "edinburgh_coastal_town": "images/backgrounds/edinburgh_coastal_town.webp",
  "mayar": "images/backgrounds/mayar.jpg?v=2",
  "pp_slag": "images/backgrounds/pp_slag.jpg",
  "pp_fort": "images/backgrounds/pp_fort.jpg",
  "pp_core": "images/backgrounds/pp_core.jpg",
  "bridge_p": "images/backgrounds/bridge_p.jpg",
  "gym_p": "images/backgrounds/gym_p.jpg",
  "hangar_p": "images/backgrounds/hangar_p.jpg",
  "storage_p": "images/backgrounds/storage_p.jpg",
  "bridge2_p": "images/backgrounds/bridge2_p.jpg",
  "cockpit_p": "images/backgrounds/cockpit_p.jpg",
  "energy_core": "images/backgrounds/energy_core.jpg",
  "pod_p": "images/backgrounds/pod_p.jpg",
  "fl_path": "images/backgrounds/fl_path.jpg",
  "fl_lake": "images/backgrounds/fl_lake.jpg",
  "fl_beech": "images/backgrounds/fl_beech.jpg",
  "fl_maple": "images/backgrounds/fl_maple.jpg",
  "fl_meadow": "images/backgrounds/fl_meadow.jpg",
  "fl_sun": "images/backgrounds/fl_sun.jpg",
  "fl_salt": "images/backgrounds/fl_salt.jpg",
  "fl_lab": "images/backgrounds/fl_lab.jpg",
  "fl_village": "images/backgrounds/fl_village.jpg",
  "fl_horizon": "images/backgrounds/fl_horizon.jpg",
  "fl_jungle_corrupt": "images/backgrounds/fl_jungle_corrupt.jpg",
  // 全星瘴气化之后的版本（tools/miasma_veins.py 画上深紫色瘴气脉络，2026-10-17）
  "fl_path_mia": "images/backgrounds/fl_path_mia.jpg",
  "fl_lake_mia": "images/backgrounds/fl_lake_mia.jpg",
  "fl_beech_mia": "images/backgrounds/fl_beech_mia.jpg",
  "fl_maple_mia": "images/backgrounds/fl_maple_mia.jpg",
  "fl_meadow_mia": "images/backgrounds/fl_meadow_mia.jpg",
  "fl_sun_mia": "images/backgrounds/fl_sun_mia.jpg",
  "fl_salt_mia": "images/backgrounds/fl_salt_mia.jpg",
  "fl_village_mia": "images/backgrounds/fl_village_mia.jpg",
  "fl_horizon_mia": "images/backgrounds/fl_horizon_mia.jpg",
  "tea_p": "images/backgrounds/tea_p.jpg",
  "teahall": "images/backgrounds/teahall.jpg"
};

// 角色立绘、立绘差分、图标  →  images/characters/
var CHARS = {
  "bttp_christmas": "images/characters/bttp_christmas.png",
  "christmas_oct": "images/characters/christmas_oct.png",
  "christmas_unicorn": "images/characters/christmas_unicorn.png",
  "christmas_may": "images/characters/christmas_may.png",
  "christmas_ace": "images/characters/christmas_ace.png",
  "vanber_christmas": "images/characters/vanber_christmas.png",
  "threego_christmas": "images/characters/threego_christmas.png",
  "ship_icon": "images/characters/ship_icon_v3.webp",
  "zwg": "images/characters/zwg.webp",
  "mm": "images/characters/mm.webp",   // 明明教官（暂定立绘）
  "threego": "images/characters/threego.webp",
  "vanber": "images/characters/vanber.webp",
  "vanber_sweat": "images/characters/vanber_sweat.webp",
  "vanber_shock": "images/characters/vanber_shock.webp",
  "vanber_smile": "images/characters/vanber_smile.webp",
  "vanber_shy": "images/characters/vanber_shy.webp",
  "threego_laugh": "images/characters/threego_laugh.webp",
  "threego_eat": "images/characters/threego_eat.webp",
  "threego_smile": "images/characters/threego_smile.webp",
  "dd": "images/characters/dd.webp",
  "dd_sad": "images/characters/dd_sad.webp",
  "bttp": "images/characters/bttp.webp",
  "bttp_god": "images/characters/bttp_god.webp",
  "bttp_smile": "images/characters/bttp_smile.webp",
  "bttp_huh": "images/characters/bttp_huh.webp",
  "drh": "images/characters/drh.webp",
  "drh_cry": "images/characters/drh_cry.webp",
  "drh_oh": "images/characters/drh_oh.webp",
  "cumber": "images/characters/cumber.webp",
  "cumber_oh": "images/characters/cumber_oh.webp",
  "cumber_smile": "images/characters/cumber_smile.webp",
  "cumber_close": "images/characters/cumber_close.webp",
  "cumber_angry": "images/characters/cumber_angry.webp",
  "drh_grin": "images/characters/drh_grin.webp",
  // 主角（pm 男主、pf 女主）：默认、大笑、惊讶、疑惑、生气、慌张、害羞
  "pm": "images/characters/pm.webp",
  "pm_laugh": "images/characters/pm_laugh.webp",
  "pm_shock": "images/characters/pm_shock.webp",
  "pm_huh": "images/characters/pm_huh.webp",
  "pm_angry": "images/characters/pm_angry.webp",
  "pm_sweat": "images/characters/pm_sweat.webp",
  "pm_shy": "images/characters/pm_shy.webp",
  "pf": "images/characters/pf.webp",
  "pf_laugh": "images/characters/pf_laugh.webp",
  "pf_shock": "images/characters/pf_shock.webp",
  "pf_huh": "images/characters/pf_huh.webp",
  "pf_angry": "images/characters/pf_angry.webp",
  "pf_sweat": "images/characters/pf_sweat.webp",
  "pf_shy": "images/characters/pf_shy.webp",
  // 辰爷（代号「常春藤怀克」，常春藤组织特工）：2026-10-18 用原型照片直接转成本作画风（和张卫国同一路子，tools/stylize_char.py）；差分是加了漫画符号的版本：大笑、恼火、慌张
  "cy": "images/characters/cy.webp?v=3",
  "rtg": "images/characters/rtg.webp?v=2",
  "cy_laugh": "images/characters/cy_laugh.webp?v=3",
  "cy_angry": "images/characters/cy_angry.webp?v=3",
  "cy_shock": "images/characters/cy_shock.webp?v=3"
};



// 没见过的精灵 / 形态：灰色实心剪影（键为 精灵id_阶段，0 是一阶）  →  images/silhouettes/
var SILHOUETTES = {
  "dragon_0": "images/silhouettes/dragon_0.png",
  "dragon_1": "images/silhouettes/dragon_1.png",
  "dragon_2": "images/silhouettes/dragon_2.png",
  "leaf_0": "images/silhouettes/leaf_0.png",
  "leaf_1": "images/silhouettes/leaf_1.png",
  "leaf_2": "images/silhouettes/leaf_2.png",
  "gorgon_0": "images/silhouettes/gorgon_0.png",
  "gorgon_1": "images/silhouettes/gorgon_1_v2.png",
  "gorgon_2": "images/silhouettes/gorgon_2_v2.png",
  "squid_0": "images/silhouettes/squid_0.png",
  "squid_1": "images/silhouettes/squid_1.png",
  "squid_2": "images/silhouettes/squid_2.png",
  "wind_0": "images/silhouettes/wind_0.png",
  "wind_1": "images/silhouettes/wind_1.png",
  "wind_2": "images/silhouettes/wind_2.png",
  "pluto_0": "images/silhouettes/pluto_0.png",
  "pluto_1": "images/silhouettes/pluto_1.png",
  "pluto_2": "images/silhouettes/pluto_2.png",
  "pede_0": "images/silhouettes/pede_0.png",
  "pede_1": "images/silhouettes/pede_1.png",
  "pede_2": "images/silhouettes/pede_2.png",
  "tagore_0": "images/silhouettes/tagore_0.png",
  "tagore_1": "images/silhouettes/tagore_1.png",
  "tagore_2": "images/silhouettes/tagore_2.png",
  "hauris_0": "images/silhouettes/hauris_0.png",
  "hauris_1": "images/silhouettes/hauris_1.png",
  "hauris_2": "images/silhouettes/hauris_2.png",
  "faraday_0": "images/silhouettes/faraday_0.png",
  "faraday_1": "images/silhouettes/faraday_1.png",
  "faraday_2": "images/silhouettes/faraday_2.png",
  "moon_0": "images/silhouettes/moon_0.png",
  "moon_1": "images/silhouettes/moon_1_v2.png",
  "frost_0": "images/silhouettes/frost_0.png",
  "frost_1": "images/silhouettes/frost_1.png",
  "frost_2": "images/silhouettes/frost_2.png",
  "wild_0": "images/silhouettes/wild_0.png",
  "wild_1": "images/silhouettes/wild_1.png",
  "wild_2": "images/silhouettes/wild_2.png",
  "hephaestus_0": "images/silhouettes/hephaestus_0.png",
  "hephaestus_1": "images/silhouettes/hephaestus_1.png",
  "hephaestus_2": "images/silhouettes/hephaestus_2.png",
  "leigong_0": "images/silhouettes/leigong_0.png",
  "leigong_1": "images/silhouettes/leigong_1.png",
  "leigong_2": "images/silhouettes/leigong_2.png",
  "inkarm_0": "images/silhouettes/inkarm_0.png",
  "inkarm_1": "images/silhouettes/inkarm_1.png",
  "inkarm_2": "images/silhouettes/inkarm_2.png",
  "barren_0": "images/silhouettes/barren_0.png",
  "barren_1": "images/silhouettes/barren_1_v2.png",
  "mush_0": "images/silhouettes/mush_0.png",
  "mush_1": "images/silhouettes/mush_1.png",
  "mush_2": "images/silhouettes/mush_2.png",
  "kaleo_0": "images/silhouettes/kaleo_0.png",
  "kaleo_1": "images/silhouettes/kaleo_1.png",
  "kaleo_2": "images/silhouettes/kaleo_2.png",
  "siren_0": "images/silhouettes/siren_0.png?v=2",
  "siren_1": "images/silhouettes/siren_1.png?v=2",
  "siren_2": "images/silhouettes/siren_2.png?v=2",
  "bone_0": "images/silhouettes/bone_0.png",
  "bone_1": "images/silhouettes/bone_1.png",
  "bone_2": "images/silhouettes/bone_2.png",
  "leafcat_0": "images/silhouettes/leafcat_0.png",
  "turkey_0": "images/silhouettes/turkey_0.png",
  "turkey_1": "images/silhouettes/turkey_1.png",
  "turkey_2": "images/silhouettes/turkey_2.png",
  "leafcat_1": "images/silhouettes/leafcat_1.png",
  "phantom_0": "images/silhouettes/phantom_0.png",
  "phantom_1": "images/silhouettes/phantom_1.png",
  "shroom_0": "images/silhouettes/shroom_0.png",
  "shroom_2": "images/silhouettes/shroom_2.png",
  "firemouse_0": "images/silhouettes/firemouse_0.png",
  "leibniz_0": "images/silhouettes/leibniz_0.png",
  "tiago_0": "images/silhouettes/tiago_0.png",
  "tiago_1": "images/silhouettes/tiago_1.png",
  "leibniz_1": "images/silhouettes/leibniz_1.png",
  "leibniz_2": "images/silhouettes/leibniz_2.png",
  "firemouse_1": "images/silhouettes/firemouse_1.png",
  "leiming_0": "images/silhouettes/leiming_0.png",
  "leiming_1": "images/silhouettes/leiming_1.png",
  "odo_0": "images/silhouettes/odo_0.png",
  "odo_1": "images/silhouettes/odo_1.png"
};

// 异色精灵的立绘（只有部分形态有）：键名规则和 PRE_SPRITES 一样，最终形态用精灵 id
// 有两种异色的精灵：第二种（更稀有，存档里 shiny: 2）在键名后加 _2，没有 _2 图时用第一种异色图
var SHINY_SPRITES = {
  "leigong_s1": "images/shiny/leigong_s1.webp",
  "leigong_s2": "images/shiny/leigong_s2.webp",
  "leigong": "images/shiny/leigong.webp",
  "hauris_s1": "images/shiny/hauris_s1.webp",
  "hauris_s2": "images/shiny/hauris_s2.webp",
  "hauris": "images/shiny/hauris.webp",
  "mush_s1": "images/shiny/mush_s1.webp",
  "mush_s1_2": "images/shiny/mush_s1_2.webp",
  "mush_s2": "images/shiny/mush_s2.webp",
  "mush_s2_2": "images/shiny/mush_s2_2.webp",
  "mush": "images/shiny/mush.webp",
  "mush_2": "images/shiny/mush_2.webp",
  "firemouse_s1": "images/shiny/firemouse_s1.webp",
  "leibniz_s1": "images/shiny/leibniz_s1.webp",
  "leibniz_s2": "images/shiny/leibniz_s2.webp",
  "leibniz": "images/shiny/leibniz.webp",
  "firemouse": "images/shiny/firemouse.webp",
  "leiming_s1": "images/shiny/leiming_s1.webp",
  "leiming": "images/shiny/leiming.webp"
};

// 剧情里出现的道具图（储存箱里的剧情道具也用这些图）
var ITEM_IMG = {
  "translator": "images/items/translator.webp",
  "helmet": "images/items/helmet.webp",
  "drone": "images/items/drone.webp",
  "plantbomb": "images/sprites/plantbomb.webp",   // 第八段 Bttp 的炸弹
  "dive": "images/items/dive.webp",   // 第十二段 潜水头盔
  "shovel": "images/items/shovel.webp",   // 世界任务「荒芜的谜团？」的小铲子
  "ink": "images/items/ink.webp",   // 第十四段 乌贼墨水结晶
  "antidote": "images/items/antidote.png"
};

// 剧情 CG（竖版大图，按主角性别分男 / 女两版；m 男主，f 女主）
var CG = {
  // land：定格时换成的横版（上下两格改成左右并排，竖图定格会被对话框挡住）
  // 第八段（2026-10-17）：先用现有立绘和背景拼的分镜版，之后可以换成画师的正式版（同名替换即可）
  "leafsave": { m: "images/cg/leafsave_f.webp", f: "images/cg/leafsave_m.webp", land: { m: "images/cg/leafsave_f_land.webp", f: "images/cg/leafsave_m_land.webp" } }     // 叶子喵登场救下主角（画师正式版，分男女）
};

// 表情（从人物立绘的各个差分里截出头像）：聊天私信和联网对战里都能发
var EMOTES = [
  { id: "threego", n: "Threego · 开心", img: "images/emotes/threego.webp" },
  { id: "threego_laugh", n: "Threego · 气鼓鼓", img: "images/emotes/threego_laugh.webp" },
  { id: "threego_eat", n: "Threego · 慌张", img: "images/emotes/threego_eat.webp" },
  { id: "threego_smile", n: "Threego · 不好意思", img: "images/emotes/threego_smile.webp" },
  { id: "drh", n: "Dr.黄 · 得意", img: "images/emotes/drh.webp" },
  { id: "drh_cry", n: "Dr.黄 · 哭哭", img: "images/emotes/drh_cry.webp" },
  { id: "drh_oh", n: "Dr.黄 · 哦？", img: "images/emotes/drh_oh.webp" },
  { id: "drh_grin", n: "Dr.黄 · 坏笑", img: "images/emotes/drh_grin.webp" },
  { id: "bttp", n: "Bttp · 平静", img: "images/emotes/bttp.webp" },
  { id: "bttp_god", n: "Bttp · 神", img: "images/emotes/bttp_god.webp" },
  { id: "bttp_smile", n: "Bttp · 微笑", img: "images/emotes/bttp_smile.webp" },
  { id: "bttp_huh", n: "Bttp · 疑惑", img: "images/emotes/bttp_huh.webp" }
];
function emoteOf(id) { for (var i = 0; i < EMOTES.length; i++) if (EMOTES[i].id === id) return EMOTES[i]; return null; }
// 私信里的表情写成「[[e:表情id]]」这样一条消息
function emoteMsg(text) { var m = /^\[\[e:([a-z_]+)\]\]$/.exec(text || ''); return m ? emoteOf(m[1]) : null; }

// BOSS在战斗中途换的形态（只在对应的战斗里出现，不进图鉴）
// 战斗中按状态换图的形态（键是 SPRITES / PRE_SPRITES 里的形态名）：dark 月之暗面（暗影系）期间，full 特性触发「光影之月」之后，
// miasma / miasmaShiny / miasmaShiny2 瘴气侵染（瘴气层数 > 0）期间换成被污染的样子（没有眼白），按异色区分普通/蓝异色/黄异色
var FORM_FX_SPRITES = {
  "moon": { "dark": "images/sprites/moon_dark.webp", "full": "images/sprites/moon_full.webp" },
  "wind": { "miasma": "images/sprites/wind_miasma.webp" },   // 瘴气六尾风王（2026-10-18 画师立绘）
  "odo": { "atk": "images/sprites/odo_atk.webp", "def": "images/sprites/odo_def.webp", "rainbow": "images/sprites/odo_rainbow.webp" },   // 奥多亚克：歼灭形态（红）/ 护阵形态（黄）/ 虹霓暴走（剧情、BOSS 限定）
  "mush": { "miasma": "images/sprites/mush_miasma.webp", "miasmaShiny": "images/sprites/mush_miasma_shiny.webp", "miasmaShiny2": "images/sprites/mush_miasma_shiny2.webp" }
};
var AWAKE_SPRITES = {
  "tagore": "images/sprites/tagore_awake_v2.webp"
};

// 雪精怪一系：保留原画，统一透明留白与战斗显示占比。
SPRITES.cooper = 'images/sprites/cooper.png';
PRE_SPRITES.cooper_s1 = 'images/pre_sprites/cooper_s1.png';
PRE_SPRITES.cooper_s2 = 'images/pre_sprites/cooper_s2.png';
