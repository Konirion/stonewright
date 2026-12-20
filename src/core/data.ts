// Content: the Bronze, Iron, Steel, Titanium, Cobalt, Mithril, Adamantine and Orichalcum ages, with Farming, Fishing, Cooking, Crafting and Herblore.
// Decisions not in the design doc are marked "review #n" (docs/DESIGN_REVIEW.md).

export type SkillId =
  | 'mining' | 'woodcutting' | 'fishing' | 'farming' | 'smithing'
  | 'cooking' | 'herblore' | 'construction' | 'crafting' | 'magic' | 'attack' | 'defence';

export const SKILLS: { id: SkillId; name: string; enabled: boolean }[] = [
  { id: 'mining', name: 'Mining', enabled: true },
  { id: 'woodcutting', name: 'Woodcutting', enabled: true },
  { id: 'smithing', name: 'Smithing', enabled: true },
  { id: 'construction', name: 'Construction', enabled: true },
  { id: 'farming', name: 'Farming', enabled: true },
  { id: 'fishing', name: 'Fishing', enabled: true },
  { id: 'cooking', name: 'Cooking', enabled: true },
  { id: 'herblore', name: 'Herblore', enabled: true },
  { id: 'crafting', name: 'Crafting', enabled: true },
  { id: 'magic', name: 'Magic', enabled: true },
  // Combat (design doc: Combat): Attack is accuracy, Defence is avoiding hits. Strength is an attribute.
  { id: 'attack', name: 'Attack', enabled: true },
  { id: 'defence', name: 'Defence', enabled: true },
];

export type PoolId = 'ore' | 'timber' | 'fish' | 'farm';
export type ItemId =
  | 'berries'
  | 'bones' | 'boarHide' | 'wolfFang' | 'goblinEar' | 'bonemeal' | 'leather'
  | 'cobaltOre' | 'cobaltBar' | 'bearings' | 'cobaltWeapon' | 'cobaltBody' | 'cobaltShield' | 'cobaltHelm'
  | 'exotic' | 'exoticPlanks' | 'tuna' | 'hemp' | 'rope' | 'ruby' | 'cutRuby' | 'emerald' | 'cutEmerald' | 'lurkerScale'
  | 'tunaCroquettes' | 'tunaFlatbread' | 'tunaTomato' | 'lures' | 'moonpearl'
  | 'stone' | 'clay' | 'coal' | 'bronzeOre' | 'ironOre' | 'softwood' | 'hardwood' | 'charcoal'
  | 'steelBar' | 'hinges' | 'hardPlanks' | 'cutStone'
  | 'steelWeapon' | 'steelBody' | 'steelShield' | 'steelHelm'
  | 'titaniumOre' | 'titaniumBar' | 'gears' | 'bricks' | 'fireClay' | 'firebricks'
  | 'titaniumWeapon' | 'titaniumBody' | 'titaniumShield' | 'titaniumHelm'
  | 'bronzeBar' | 'ironBar' | 'rivets' | 'nails' | 'planks'
  | 'bronzeWeapon' | 'bronzeBody' | 'bronzeShield' | 'bronzeHelm'
  | 'ironWeapon' | 'ironBody' | 'ironShield' | 'ironHelm'
  | 'grilledShrimp' | 'grilledSalmon' | 'grilledTuna'
  | 'potato' | 'flax' | 'wheat' | 'tomato' | 'cord' | 'shrimp' | 'salmon'
  | 'shrimpHash' | 'shrimpDumplings' | 'shrimpPomodoro' | 'salmonHash' | 'salmonCroute' | 'salmonTomato'
  | 'silverOre' | 'goldOre' | 'sapphire' | 'cutSapphire' | 'silverBar' | 'goldBar' | 'silverJewelry' | 'goldJewelry'
  | 'pipes' | 'glimmerleaf' | 'marshmint' | 'emberthyme' | 'doses'
  | 'mithrilOre' | 'mithrilBar' | 'springs' | 'mithrilWeapon' | 'mithrilBody' | 'mithrilShield' | 'mithrilHelm'
  | 'yew' | 'yewPlanks' | 'lakeChar' | 'cloudberries' | 'grilledChar' | 'charRosti' | 'charPie' | 'charCloudberry' | 'bearPelt'
  | 'adamantineOre' | 'adamantineBar' | 'plates' | 'adamantineWeapon' | 'adamantineBody' | 'adamantineShield' | 'adamantineHelm'
  | 'diamond' | 'cutDiamond' | 'crayfish' | 'starfennel' | 'grilledCrayfish' | 'crayfishBoil' | 'crayfishPasty' | 'crayfishTart' | 'magmaCrystal'
  | 'ironwood' | 'ironwoodPlanks' | 'trollFat'
  | 'orichalcumOre' | 'orichalcumBar' | 'sigils' | 'orichalcumWeapon' | 'orichalcumBody' | 'orichalcumShield' | 'orichalcumHelm'
  | 'shark' | 'dragonroot' | 'grilledShark' | 'sharkMash' | 'sharkPie' | 'sharkCloudberry' | 'guardianCore'
  // The Last Seam (rung 10): orichalcum as ore, and the Heart of the Mountain's heartstones for the Masterwork.
  | 'seamOre' | 'heartstone';

export interface ItemDef { id: ItemId; name: string; pool?: PoolId; tab: SkillId; icon: string }

export const ITEMS: Record<ItemId, ItemDef> = {
  stone: { id: 'stone', name: 'Stone', pool: 'ore', tab: 'mining', icon: '🪨' },
  clay: { id: 'clay', name: 'Clay', pool: 'ore', tab: 'mining', icon: '🟫' },
  coal: { id: 'coal', name: 'Coal', pool: 'ore', tab: 'mining', icon: '⚫' },
  bronzeOre: { id: 'bronzeOre', name: 'Bronze ore', pool: 'ore', tab: 'mining', icon: '🟠' },
  ironOre: { id: 'ironOre', name: 'Iron ore', pool: 'ore', tab: 'mining', icon: '🔘' },
  hardwood: { id: 'hardwood', name: 'Hardwood logs', pool: 'timber', tab: 'woodcutting', icon: '🌳' },
  steelBar: { id: 'steelBar', name: 'Steel bar', tab: 'smithing', icon: '🟦' },
  hinges: { id: 'hinges', name: 'Steel hinges', tab: 'smithing', icon: '🪝' },
  hardPlanks: { id: 'hardPlanks', name: 'Hardwood planks', tab: 'construction', icon: '🟫' },
  steelWeapon: { id: 'steelWeapon', name: 'Steel sword', tab: 'smithing', icon: '🗡️' },
  steelBody: { id: 'steelBody', name: 'Steel platebody', tab: 'smithing', icon: '🧥' },
  steelShield: { id: 'steelShield', name: 'Steel shield', tab: 'smithing', icon: '🛡️' },
  steelHelm: { id: 'steelHelm', name: 'Steel helm', tab: 'smithing', icon: '⛑️' },
  titaniumOre: { id: 'titaniumOre', name: 'Titanium ore', pool: 'ore', tab: 'mining', icon: '⚪' },
  titaniumBar: { id: 'titaniumBar', name: 'Titanium bar', tab: 'smithing', icon: '⬛' },
  gears: { id: 'gears', name: 'Titanium gears', tab: 'smithing', icon: '⚙️' },
  bricks: { id: 'bricks', name: 'Bricks', tab: 'smithing', icon: '🧱' },
  fireClay: { id: 'fireClay', name: 'Fire clay', tab: 'smithing', icon: '🟥' },
  firebricks: { id: 'firebricks', name: 'Firebricks', tab: 'smithing', icon: '🔥' },
  titaniumWeapon: { id: 'titaniumWeapon', name: 'Titanium sword', tab: 'smithing', icon: '🗡️' },
  titaniumBody: { id: 'titaniumBody', name: 'Titanium platebody', tab: 'smithing', icon: '🧥' },
  titaniumShield: { id: 'titaniumShield', name: 'Titanium shield', tab: 'smithing', icon: '🛡️' },
  titaniumHelm: { id: 'titaniumHelm', name: 'Titanium helm', tab: 'smithing', icon: '⛑️' },
  charcoal: { id: 'charcoal', name: 'Charcoal', tab: 'smithing', icon: '🌑' },
  softwood: { id: 'softwood', name: 'Softwood logs', pool: 'timber', tab: 'woodcutting', icon: '🪵' },
  bronzeBar: { id: 'bronzeBar', name: 'Bronze bar', tab: 'smithing', icon: '🟧' },
  ironBar: { id: 'ironBar', name: 'Iron bar', tab: 'smithing', icon: '⬜' },
  rivets: { id: 'rivets', name: 'Bronze rivets', tab: 'smithing', icon: '🔩' },
  nails: { id: 'nails', name: 'Iron nails', tab: 'smithing', icon: '📌' },
  planks: { id: 'planks', name: 'Softwood planks', tab: 'construction', icon: '🟨' },
  cutStone: { id: 'cutStone', name: 'Cut stone', tab: 'construction', icon: '🧊' },
  bronzeWeapon: { id: 'bronzeWeapon', name: 'Bronze sword', tab: 'smithing', icon: '🗡️' },
  bronzeBody: { id: 'bronzeBody', name: 'Bronze platebody', tab: 'smithing', icon: '🧥' },
  bronzeShield: { id: 'bronzeShield', name: 'Bronze shield', tab: 'smithing', icon: '🛡️' },
  bronzeHelm: { id: 'bronzeHelm', name: 'Bronze helm', tab: 'smithing', icon: '⛑️' },
  ironWeapon: { id: 'ironWeapon', name: 'Iron sword', tab: 'smithing', icon: '🗡️' },
  ironBody: { id: 'ironBody', name: 'Iron platebody', tab: 'smithing', icon: '🧥' },
  ironShield: { id: 'ironShield', name: 'Iron shield', tab: 'smithing', icon: '🛡️' },
  ironHelm: { id: 'ironHelm', name: 'Iron helm', tab: 'smithing', icon: '⛑️' },
  potato: { id: 'potato', name: 'Potatoes', pool: 'farm', tab: 'farming', icon: '🥔' },
  flax: { id: 'flax', name: 'Flax', pool: 'farm', tab: 'farming', icon: '🌾' },
  wheat: { id: 'wheat', name: 'Wheat', pool: 'farm', tab: 'farming', icon: '🌾' },
  tomato: { id: 'tomato', name: 'Tomatoes', pool: 'farm', tab: 'farming', icon: '🍅' },
  // Early food (design doc: Combat, Early food): foraged in Kettle Hollow, eaten raw. Capped with the farm pool.
  berries: { id: 'berries', name: 'Wild berries', pool: 'farm', tab: 'cooking', icon: '🫐' },
  cord: { id: 'cord', name: 'Flax cord', tab: 'crafting', icon: '🧵' },
  shrimp: { id: 'shrimp', name: 'Shrimp', pool: 'fish', tab: 'fishing', icon: '🦐' },
  salmon: { id: 'salmon', name: 'Salmon', pool: 'fish', tab: 'fishing', icon: '🐟' },
  // Grilled fish (design doc: Cooking, the Firepit): a plain food from the Firepit, before the Kitchen.
  grilledShrimp: { id: 'grilledShrimp', name: 'Grilled shrimp', tab: 'cooking', icon: '🍤' },
  grilledSalmon: { id: 'grilledSalmon', name: 'Grilled salmon', tab: 'cooking', icon: '🐟' },
  grilledTuna: { id: 'grilledTuna', name: 'Grilled tuna', tab: 'cooking', icon: '🐟' },
  shrimpHash: { id: 'shrimpHash', name: 'Crispy Shrimp Hash', tab: 'cooking', icon: '🍳' },
  shrimpDumplings: { id: 'shrimpDumplings', name: 'Shrimp Dumplings', tab: 'cooking', icon: '🥟' },
  shrimpPomodoro: { id: 'shrimpPomodoro', name: 'Shrimp Pomodoro', tab: 'cooking', icon: '🍝' },
  salmonHash: { id: 'salmonHash', name: 'Smoked Salmon Hash', tab: 'cooking', icon: '🍳' },
  salmonCroute: { id: 'salmonCroute', name: 'Salmon en Croûte', tab: 'cooking', icon: '🥧' },
  salmonTomato: { id: 'salmonTomato', name: 'Tomato-Glazed Salmon', tab: 'cooking', icon: '🍣' },
  silverOre: { id: 'silverOre', name: 'Silver ore', pool: 'ore', tab: 'mining', icon: '🥈' },
  goldOre: { id: 'goldOre', name: 'Gold ore', pool: 'ore', tab: 'mining', icon: '🥇' },
  sapphire: { id: 'sapphire', name: 'Sapphire', tab: 'mining', icon: '💎' },
  cutSapphire: { id: 'cutSapphire', name: 'Cut sapphire', tab: 'crafting', icon: '🔷' },
  silverBar: { id: 'silverBar', name: 'Silver bar', tab: 'smithing', icon: '🪙' },
  goldBar: { id: 'goldBar', name: 'Gold bar', tab: 'smithing', icon: '🟡' },
  silverJewelry: { id: 'silverJewelry', name: 'Silver jewellery', tab: 'crafting', icon: '📿' },
  goldJewelry: { id: 'goldJewelry', name: 'Gold jewellery', tab: 'crafting', icon: '👑' },
  pipes: { id: 'pipes', name: 'Iron pipes', tab: 'smithing', icon: '🔧' },
  glimmerleaf: { id: 'glimmerleaf', name: 'Glimmerleaf', pool: 'farm', tab: 'farming', icon: '🌿' },
  // Marshmint (2026-12-03): the herb between glimmerleaf and emberthyme, so Herblore 1 to 29 isn't one herb.
  marshmint: { id: 'marshmint', name: 'Marshmint', pool: 'farm', tab: 'farming', icon: '🍃' },
  emberthyme: { id: 'emberthyme', name: 'Emberthyme', pool: 'farm', tab: 'farming', icon: '🌱' },
  doses: { id: 'doses', name: 'Plain doses', tab: 'herblore', icon: '🧪' },
  // Combat signature drops (Combat: signature drops). Uncapped, like gems.
  bones: { id: 'bones', name: 'Bones', tab: 'attack', icon: '🦴' },
  boarHide: { id: 'boarHide', name: 'Boar hide', tab: 'attack', icon: '🐗' },
  wolfFang: { id: 'wolfFang', name: 'Wolf fang', tab: 'attack', icon: '🦷' },
  goblinEar: { id: 'goblinEar', name: 'Goblin ear', tab: 'attack', icon: '👂' },
  bonemeal: { id: 'bonemeal', name: 'Bonemeal', tab: 'farming', icon: '🥣' },
  leather: { id: 'leather', name: 'Leather', tab: 'crafting', icon: '🟤' },
  // The Cobalt age (rung 5, level 40).
  cobaltOre: { id: 'cobaltOre', name: 'Cobalt ore', pool: 'ore', tab: 'mining', icon: '🔵' },
  cobaltBar: { id: 'cobaltBar', name: 'Cobalt bar', tab: 'smithing', icon: '🟦' },
  bearings: { id: 'bearings', name: 'Cobalt bearings', tab: 'smithing', icon: '🔘' },
  cobaltWeapon: { id: 'cobaltWeapon', name: 'Cobalt sword', tab: 'smithing', icon: '🗡️' },
  cobaltBody: { id: 'cobaltBody', name: 'Cobalt platebody', tab: 'smithing', icon: '🧥' },
  cobaltShield: { id: 'cobaltShield', name: 'Cobalt shield', tab: 'smithing', icon: '🛡️' },
  cobaltHelm: { id: 'cobaltHelm', name: 'Cobalt helm', tab: 'smithing', icon: '⛑️' },
  exotic: { id: 'exotic', name: 'Teak logs', pool: 'timber', tab: 'woodcutting', icon: '🪵' },
  exoticPlanks: { id: 'exoticPlanks', name: 'Teak planks', tab: 'construction', icon: '🟧' },
  tuna: { id: 'tuna', name: 'Tuna', pool: 'fish', tab: 'fishing', icon: '🐟' },
  hemp: { id: 'hemp', name: 'Hemp', pool: 'farm', tab: 'farming', icon: '🌿' },
  rope: { id: 'rope', name: 'Rope', tab: 'crafting', icon: '🪢' },
  ruby: { id: 'ruby', name: 'Ruby', tab: 'mining', icon: '♦️' },
  cutRuby: { id: 'cutRuby', name: 'Cut ruby', tab: 'crafting', icon: '🔴' },
  // Emeralds (2026-12-03): the gem between sapphires and rubies, for the Prospector's Ring.
  emerald: { id: 'emerald', name: 'Emerald', tab: 'mining', icon: '💚' },
  cutEmerald: { id: 'cutEmerald', name: 'Cut emerald', tab: 'crafting', icon: '✳️' },
  lurkerScale: { id: 'lurkerScale', name: 'Lurker scale', tab: 'attack', icon: '🐚' },
  tunaCroquettes: { id: 'tunaCroquettes', name: 'Tuna Croquettes', tab: 'cooking', icon: '🍘' },
  tunaFlatbread: { id: 'tunaFlatbread', name: 'Tuna Flatbread', tab: 'cooking', icon: '🫓' },
  tunaTomato: { id: 'tunaTomato', name: 'Tomato-Seared Tuna', tab: 'cooking', icon: '🍅' },
  lures: { id: 'lures', name: 'Silver lures', tab: 'crafting', icon: '🪝' },
  moonpearl: { id: 'moonpearl', name: 'Moonpearl', tab: 'fishing', icon: '🌕' },
  // The Mithril age (rung 6, level 50): Mistmere, over the high pass (docs/PLAN_TRAVEL_AND_MITHRIL.md).
  mithrilOre: { id: 'mithrilOre', name: 'Mithril ore', pool: 'ore', tab: 'mining', icon: '⚪' },
  mithrilBar: { id: 'mithrilBar', name: 'Mithril bar', tab: 'smithing', icon: '⬜' },
  springs: { id: 'springs', name: 'Mithril springs', tab: 'smithing', icon: '🌀' },
  mithrilWeapon: { id: 'mithrilWeapon', name: 'Mithril sword', tab: 'smithing', icon: '🗡️' },
  mithrilBody: { id: 'mithrilBody', name: 'Mithril platebody', tab: 'smithing', icon: '🧥' },
  mithrilShield: { id: 'mithrilShield', name: 'Mithril shield', tab: 'smithing', icon: '🛡️' },
  mithrilHelm: { id: 'mithrilHelm', name: 'Mithril helm', tab: 'smithing', icon: '⛑️' },
  yew: { id: 'yew', name: 'Yew logs', pool: 'timber', tab: 'woodcutting', icon: '🪵' },
  yewPlanks: { id: 'yewPlanks', name: 'Yew planks', tab: 'construction', icon: '🟫' },
  lakeChar: { id: 'lakeChar', name: 'Lake char', pool: 'fish', tab: 'fishing', icon: '🐟' },
  cloudberries: { id: 'cloudberries', name: 'Cloudberries', pool: 'farm', tab: 'farming', icon: '🍊' },
  grilledChar: { id: 'grilledChar', name: 'Grilled char', tab: 'cooking', icon: '🐟' },
  charRosti: { id: 'charRosti', name: 'Char Rösti', tab: 'cooking', icon: '🥔' },
  charPie: { id: 'charPie', name: 'Lakeside Char Pie', tab: 'cooking', icon: '🥧' },
  charCloudberry: { id: 'charCloudberry', name: 'Cloudberry-Glazed Char', tab: 'cooking', icon: '🍊' },
  bearPelt: { id: 'bearPelt', name: 'Fell bear pelt', tab: 'attack', icon: '🐻' },
  // The Adamantine age (rung 7, level 60): the Ashen Steps, up the ash road (docs/PLAN_TRAVEL_AND_MITHRIL.md).
  adamantineOre: { id: 'adamantineOre', name: 'Adamantine ore', pool: 'ore', tab: 'mining', icon: '🟢' },
  adamantineBar: { id: 'adamantineBar', name: 'Adamantine bar', tab: 'smithing', icon: '🟩' },
  plates: { id: 'plates', name: 'Adamantine plates', tab: 'smithing', icon: '🔲' },
  adamantineWeapon: { id: 'adamantineWeapon', name: 'Adamantine sword', tab: 'smithing', icon: '🗡️' },
  adamantineBody: { id: 'adamantineBody', name: 'Adamantine platebody', tab: 'smithing', icon: '🧥' },
  adamantineShield: { id: 'adamantineShield', name: 'Adamantine shield', tab: 'smithing', icon: '🛡️' },
  adamantineHelm: { id: 'adamantineHelm', name: 'Adamantine helm', tab: 'smithing', icon: '⛑️' },
  diamond: { id: 'diamond', name: 'Diamond', tab: 'mining', icon: '💎' },
  cutDiamond: { id: 'cutDiamond', name: 'Cut diamond', tab: 'crafting', icon: '💠' },
  crayfish: { id: 'crayfish', name: 'Crayfish', pool: 'fish', tab: 'fishing', icon: '🦞' },
  starfennel: { id: 'starfennel', name: 'Starfennel', pool: 'farm', tab: 'farming', icon: '🌿' },
  grilledCrayfish: { id: 'grilledCrayfish', name: 'Grilled crayfish', tab: 'cooking', icon: '🦞' },
  crayfishBoil: { id: 'crayfishBoil', name: 'Crayfish Boil', tab: 'cooking', icon: '🍲' },
  crayfishPasty: { id: 'crayfishPasty', name: 'Crayfish Pasty', tab: 'cooking', icon: '🥟' },
  crayfishTart: { id: 'crayfishTart', name: 'Cloudberry Crayfish Tart', tab: 'cooking', icon: '🥧' },
  magmaCrystal: { id: 'magmaCrystal', name: 'Magma crystal', tab: 'attack', icon: '🔶' },
  // Hollowcrown (rung 8, level 70): old forest past the gorge bridge. No new metal at 70.
  ironwood: { id: 'ironwood', name: 'Ironwood logs', pool: 'timber', tab: 'woodcutting', icon: '🪵' },
  ironwoodPlanks: { id: 'ironwoodPlanks', name: 'Ironwood planks', tab: 'construction', icon: '🟫' },
  trollFat: { id: 'trollFat', name: 'Troll fat', tab: 'attack', icon: '🫙' },
  // The Orichalcum age (rung 9, level 80): Emberfall, the ruined harbour city of the old smiths. Orichalcum is salvaged
  // from their ruins: half-melted old work full of slag, which is why a bar takes so much ore and so long to smelt.
  orichalcumOre: { id: 'orichalcumOre', name: 'Orichalcum scrap', pool: 'ore', tab: 'mining', icon: '🟠' },
  orichalcumBar: { id: 'orichalcumBar', name: 'Orichalcum bar', tab: 'smithing', icon: '🟧' },
  sigils: { id: 'sigils', name: 'Orichalcum sigils', tab: 'smithing', icon: '🔆' },
  orichalcumWeapon: { id: 'orichalcumWeapon', name: 'Orichalcum sword', tab: 'smithing', icon: '🗡️' },
  orichalcumBody: { id: 'orichalcumBody', name: 'Orichalcum platebody', tab: 'smithing', icon: '🧥' },
  orichalcumShield: { id: 'orichalcumShield', name: 'Orichalcum shield', tab: 'smithing', icon: '🛡️' },
  orichalcumHelm: { id: 'orichalcumHelm', name: 'Orichalcum helm', tab: 'smithing', icon: '⛑️' },
  shark: { id: 'shark', name: 'Shark', pool: 'fish', tab: 'fishing', icon: '🦈' },
  dragonroot: { id: 'dragonroot', name: 'Dragonroot', pool: 'farm', tab: 'farming', icon: '🌶️' },
  grilledShark: { id: 'grilledShark', name: 'Grilled shark', tab: 'cooking', icon: '🦈' },
  sharkMash: { id: 'sharkMash', name: 'Shark Steak and Mash', tab: 'cooking', icon: '🥩' },
  sharkPie: { id: 'sharkPie', name: 'Shark Pie', tab: 'cooking', icon: '🥧' },
  sharkCloudberry: { id: 'sharkCloudberry', name: 'Cloudberry-Glazed Shark', tab: 'cooking', icon: '🍊' },
  guardianCore: { id: 'guardianCore', name: 'Guardian core', tab: 'attack', icon: '🔸' },
  seamOre: { id: 'seamOre', name: 'Seam ore', pool: 'ore', tab: 'mining', icon: '🟠' },
  heartstone: { id: 'heartstone', name: 'Heartstone', tab: 'attack', icon: '🔶' },
};

/**
 * Item names with a number in front (writing style: "4 bronze bars", "1 softwood log"). A name in ITEMS is the
 * label form. Names that are already plural or a mass noun ("Softwood logs", "Clay") get a singular for counts
 * of one; countable singular names ("Bronze bar") get a plural.
 */
const ONE: Partial<Record<ItemId, string>> = {
  potato: 'Potato', tomato: 'Tomato', berries: 'Wild berry', softwood: 'Softwood log', hardwood: 'Hardwood log', exotic: 'Teak log',
  planks: 'Softwood plank', hardPlanks: 'Hardwood plank', exoticPlanks: 'Teak plank', bricks: 'Brick', firebricks: 'Firebrick', cutStone: 'Cut stone block',
  rivets: 'Bronze rivet', nails: 'Iron nail', hinges: 'Steel hinge', gears: 'Titanium gear', bearings: 'Cobalt bearing', pipes: 'Iron pipe',
  lures: 'Silver lure', doses: 'Plain dose', bones: 'Bone', tunaCroquettes: 'Tuna Croquette',
  yew: 'Yew log', yewPlanks: 'Yew plank', cloudberries: 'Cloudberry', springs: 'Mithril spring', plates: 'Adamantine plate', crayfishPasty: 'Crayfish Pasty',
  ironwood: 'Ironwood log', ironwoodPlanks: 'Ironwood plank', sigils: 'Orichalcum sigil', sharkPie: 'Shark Pie',
};
const COUNTABLE = /( bar| sword| platebody| shield| helm|apphire| ruby| fang| hide| ear| scale|pearl| pelt| crystal|iamond| Pasty| core|^Shark|^Ruby|^Sapphire)$/;
const plural = (name: string): string => (name.endsWith('y') && !/[aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : `${name}s`);
/** An item's name for `n` of it: "Bronze bar" / "Bronze bars", "Softwood log" / "Softwood logs". */
/** Short names for dishes, where space is tight (commission rows): "Shrimp hash" for "Crispy Shrimp Hash". */
export const SHORT_NAMES: Partial<Record<ItemId, string>> = {
  shrimpHash: 'Shrimp hash', salmonCroute: 'Salmon croûte', salmonHash: 'Salmon hash', salmonTomato: 'Glazed salmon',
  tunaTomato: 'Seared tuna', charPie: 'Char pie', charCloudberry: 'Glazed char', crayfishTart: 'Crayfish tart',
  sharkMash: 'Shark and mash', sharkCloudberry: 'Glazed shark',
};
/** itemName with the short name where there is one. */
export function shortItemName(id: ItemId, n: number): string {
  const s = SHORT_NAMES[id];
  if (!s) return itemName(id, n);
  return Math.abs(n - 1) < 1e-9 || !COUNTABLE.test(s) ? s : plural(s);
}

export function itemName(id: ItemId, n: number): string {
  const name = ITEMS[id].name;
  const one = Math.abs(n - 1) < 1e-9;
  if (one) return ONE[id] ?? name;
  return COUNTABLE.test(name) ? plural(name) : name;
}

export type ToolSlot = 'pickaxe' | 'axe' | 'hoe'; // the hoe: Farming's tool (2026-12-10)
/** Fishing tools live on a small tool belt, one per fish type (Gathering ladders: Fishing). */
export type FishToolId = 'net' | 'rod' | 'driftNet' | 'harpoon' | 'cageTrap' | 'sharkHarpoon';

export interface NodeDef {
  id: string; name: string; skill: 'mining' | 'woodcutting' | 'fishing'; item: ItemId;
  level: number; rung: number; tool: ToolSlot | FishToolId;
  /** A town project that must be built to reach this node (the river bridge for the Saltreach). */
  project?: ProjectId;
  /** A building that must exist (the Dock for fishing). */
  building?: BuildingId;
  /** Fishing: the time of day this fish bites best (Fishing: bite times). */
  bite?: 'Morning' | 'Day' | 'Evening' | 'Night';
  /** Action time × this and XP × this, for spots that are quicker or slower than their tier (Levels and XP: Speeds). */
  time?: number; xpMult?: number;
  /** Items each swing brings up (the cinder seam's coal comes up in lumps of 3). */
  perSwing?: number;
}
/** Fishing: during a fish's bite time, each catch is 1.25x as fast (about +6% over a whole day). */
export const BITE_SPEED = 1.25;
/**
 * Frenzies, only during bite time: 1 catch in 60 starts one, and the next 20 catches are 1.5x faster again
 * (on top of the bite). It ends early if the bite time ends.
 */
/**
 * Frenzies at bite time: 1 catch in 60 starts one, and the next 20 catches are 1.5x faster. With lures switched on and
 * one in the Storehouse (used only when a frenzy starts, never during one): 1 in 15 and 25 catches (2026-12-04; it was
 * 1 in 40, then 1 in 30, with no longer frenzy).
 */
export const FRENZY = { chance: 1 / 60, catches: 20, speed: 1.5, lureChance: 1 / 15, lureCatches: 25 };

// Review #5: Stone, Clay and Coal sit at Mining 1 / rung 1. Review #6: a node's tool tier is its rung; one below works at ×4.
export const NODES: NodeDef[] = [
  { id: 'stone', name: 'Quarry stone', skill: 'mining', item: 'stone', level: 1, rung: 1, tool: 'pickaxe', time: 0.9, xpMult: 0.8 },
  { id: 'clay', name: 'Clay bank', skill: 'mining', item: 'clay', level: 1, rung: 1, tool: 'pickaxe', time: 0.8, xpMult: 0.7 },
  { id: 'bronzeOre', name: 'Copper and tin', skill: 'mining', item: 'bronzeOre', level: 1, rung: 1, tool: 'pickaxe' },
  { id: 'ironOre', name: 'Iron vein', skill: 'mining', item: 'ironOre', level: 10, rung: 2, tool: 'pickaxe' },
  // Fuel by era: charcoal (from logs) for Bronze and Iron; coal is the Steel age's new resource, mined from level 20.
  { id: 'coal', name: 'Cinder Pits coal seam', skill: 'mining', item: 'coal', level: 20, rung: 3, tool: 'pickaxe', xpMult: 0.9 },
  // The same iron ore from a deeper, farther vein: slower per item, but tier-3 XP for Mining 20 to 30.
  { id: 'deepIron', name: 'Deep iron vein', skill: 'mining', item: 'ironOre', level: 20, rung: 3, tool: 'pickaxe', time: 1.15, xpMult: 1.3 },
  // Silver (Mining 14) and Gold (Mining 38, the Saltreach) for jewelry. Sapphires drop while mining tier-3+ nodes from Mining 26.
  { id: 'silverOre', name: 'Silver seam', skill: 'mining', item: 'silverOre', level: 14, rung: 2, tool: 'pickaxe', time: 1.25, xpMult: 1.5 },
  { id: 'goldOre', name: 'Cliff gold vein', skill: 'mining', item: 'goldOre', level: 38, rung: 4, tool: 'pickaxe', project: 'bridge', time: 1.4, xpMult: 1.7 },
  { id: 'titaniumOre', name: 'Cliff titanium lode', skill: 'mining', item: 'titaniumOre', level: 30, rung: 4, tool: 'pickaxe', project: 'bridge' },
  { id: 'softwood', name: 'Pine stand', skill: 'woodcutting', item: 'softwood', level: 1, rung: 1, tool: 'axe' },
  { id: 'hardwood', name: 'Oak grove', skill: 'woodcutting', item: 'hardwood', level: 20, rung: 3, tool: 'axe' },
  // In-between spots (2026-12-01): the same logs from farther out, with the next tier's XP, so no ten-level stretch
  // goes without something new. Old pines in the hills (Woodcutting 10) and coastal oaks on the Saltreach (30).
  { id: 'hillPines', name: 'Old hill pines', skill: 'woodcutting', item: 'softwood', level: 10, rung: 2, tool: 'axe', time: 1.15, xpMult: 1.3 },
  { id: 'coastOaks', name: 'Coastal oaks', skill: 'woodcutting', item: 'hardwood', level: 30, rung: 4, tool: 'axe', project: 'bridge', time: 1.15, xpMult: 1.3 },
  // The Cobalt age: Bluewater Isle (area 5), reached by the ferry. Rubies drop while mining tier-5 nodes from Mining 47.
  { id: 'cobaltOre', name: 'Black-rock cobalt seam', skill: 'mining', item: 'cobaltOre', level: 40, rung: 5, tool: 'pickaxe', project: 'ferry' },
  { id: 'exotic', name: 'Teak forest', skill: 'woodcutting', item: 'exotic', level: 45, rung: 5, tool: 'axe', project: 'ferry', time: 0.9 },
  // The Mithril age: Mistmere (area 6), over the high pass.
  { id: 'mithrilOre', name: 'Mithril lode', skill: 'mining', item: 'mithrilOre', level: 50, rung: 6, tool: 'pickaxe', project: 'highPass' },
  { id: 'yew', name: 'Yew wood', skill: 'woodcutting', item: 'yew', level: 55, rung: 6, tool: 'axe', project: 'highPass', time: 1.2, xpMult: 1.4 },
  // The Adamantine age: the Ashen Steps (area 7), up the ash road. No new wood: ironwood waits for Hollowcrown.
  // Hollowcrown (area 8): ironwood at Woodcutting 70. The Adamantine axe is its axe (no new metal at 70).
  { id: 'ironwood', name: 'Ironwood stand', skill: 'woodcutting', item: 'ironwood', level: 70, rung: 8, tool: 'axe', project: 'gorgeBridge', time: 1.25, xpMult: 1.35 },
  // Emberfall (area 9): orichalcum scrap dug out of the old smiths' ruins.
  { id: 'orichalcumOre', name: 'Ruined forge halls', skill: 'mining', item: 'orichalcumOre', level: 80, rung: 9, tool: 'pickaxe', project: 'oldWay' },
  // The Last Seam (area 10, rung 10): the seam the old smiths dug their orichalcum from, behind the relit forge.
  { id: 'seamOre', name: 'The Last Seam', skill: 'mining', item: 'seamOre', level: 90, rung: 10, tool: 'pickaxe', project: 'oldForge' },
  // The cinder seam (2026-11-29): hot black coal on the Ashen Steps. 3 coal a swing, so late-game coal
  // is worth mining instead of a tier-3 chore. The same coal as the Cinder Pits.
  // Half the XP since 2026-12-16 (it was 0.9): on a first run it taught four times what adamantine ore did.
  { id: 'cinderSeam', name: 'Cinder seam', skill: 'mining', item: 'coal', level: 60, rung: 7, tool: 'pickaxe', project: 'ashRoad', perSwing: 3, xpMult: 0.45 },
  { id: 'adamantineOre', name: 'Obsidian adamantine seam', skill: 'mining', item: 'adamantineOre', level: 60, rung: 7, tool: 'pickaxe', project: 'ashRoad' },
  // Fishing: each fish has its own tool at its metal tier.
  { id: 'shrimp', name: 'Shrimp shallows', skill: 'fishing', item: 'shrimp', level: 1, rung: 1, tool: 'net', building: 'dock', bite: 'Day', time: 0.8, xpMult: 0.75 },
  { id: 'salmon', name: 'Salmon run', skill: 'fishing', item: 'salmon', level: 20, rung: 3, tool: 'rod', building: 'dock', bite: 'Morning', time: 1.1, xpMult: 1.2 },
  // In-between spot (2026-12-01): big salmon at the river mouth on the Saltreach, tier-4 XP for Fishing 30 to 40.
  { id: 'mouthSalmon', name: 'River mouth salmon', skill: 'fishing', item: 'salmon', level: 30, rung: 4, tool: 'rod', building: 'dock', bite: 'Evening', project: 'bridge', time: 1.25, xpMult: 1.45 },
  { id: 'tuna', name: 'Tuna grounds', skill: 'fishing', item: 'tuna', level: 40, rung: 5, tool: 'driftNet', building: 'dock', bite: 'Night', project: 'ferry', time: 0.9 },
  { id: 'lakeChar', name: 'Mistmere char', skill: 'fishing', item: 'lakeChar', level: 50, rung: 6, tool: 'harpoon', building: 'dock', bite: 'Evening', project: 'highPass', time: 1.2, xpMult: 1.3 },
  // Instead of the design doc's lobster, which doesn't fit hot springs: the same tier, a cage trap.
  { id: 'shark', name: 'Old harbour sharks', skill: 'fishing', item: 'shark', level: 80, rung: 9, tool: 'sharkHarpoon', building: 'dock', bite: 'Morning', project: 'oldWay', time: 1.5, xpMult: 0.6 },
  { id: 'crayfish', name: 'Hot-spring crayfish', skill: 'fishing', item: 'crayfish', level: 60, rung: 7, tool: 'cageTrap', building: 'dock', bite: 'Night', project: 'ashRoad', time: 0.75, xpMult: 0.75 },
];

export interface FishToolDef { id: FishToolId; name: string; tier: number; cost: Cost; smithing: number; trial?: MetalDef['id'] }
/** Fishing tools: Bronze Net 2 bars + 8 cord; Steel Rod 2 bars + 4 cord + a plank handle. */
export const FISH_TOOLS: FishToolDef[] = [
  { id: 'net', name: 'Bronze Net', tier: 1, cost: { bronzeBar: 2, cord: 8 }, smithing: 1 },
  { id: 'rod', name: 'Steel Rod', tier: 3, cost: { steelBar: 2, cord: 4, planks: 1 }, smithing: 20, trial: 'iron' },
  { id: 'driftNet', name: 'Cobalt Drift Net', tier: 5, cost: { cobaltBar: 2, rope: 20 }, smithing: 40, trial: 'titanium' },
  { id: 'harpoon', name: 'Mithril Harpoon', tier: 6, cost: { mithrilBar: 2, rope: 20 }, smithing: 50, trial: 'cobalt' },
  { id: 'sharkHarpoon', name: 'Orichalcum Harpoon', tier: 9, cost: { orichalcumBar: 1, rope: 6 }, smithing: 80, trial: 'adamantine' },
  { id: 'cageTrap', name: 'Adamantine Cage Trap', tier: 7, cost: { adamantineBar: 2, yewPlanks: 6, rope: 10 }, smithing: 60, trial: 'mithril' },
];

/** Farming: crops grow in real time on beds; growthHours(t) = 2 × 1.25^(t−1). */
export interface CropDef { id: ItemId; name: string; level: number; rung: number; use: string; /** XP × this (default 1; Levels and XP: Speeds). */ xpMult?: number }
export const CROPS: CropDef[] = [
  { id: 'potato', name: 'Potato', level: 1, rung: 1, use: 'Food' },
  { id: 'flax', name: 'Flax', level: 1, rung: 1, use: 'Cord', xpMult: 0.9 },
  { id: 'wheat', name: 'Wheat', level: 15, rung: 2, use: 'Food' },
  { id: 'tomato', name: 'Tomato', level: 30, rung: 4, use: 'Food', xpMult: 1.1 },
  { id: 'glimmerleaf', name: 'Glimmerleaf', level: 10, rung: 2, use: 'Potions', xpMult: 1.2 },
  { id: 'marshmint', name: 'Marshmint', level: 20, rung: 3, use: 'Potions', xpMult: 1.2 },
  { id: 'emberthyme', name: 'Emberthyme', level: 30, rung: 4, use: 'Potions', xpMult: 1.2 },
  { id: 'hemp', name: 'Hemp', level: 35, rung: 4, use: 'Rope', xpMult: 1.1 },
  // The Mithril age: grown at home, and found wild by foraging at Mistmere.
  { id: 'cloudberries', name: 'Cloudberries', level: 45, rung: 6, use: 'Food', xpMult: 2.2 },
  // The Adamantine age's herb: grown at home, and found wild when foraging on the Ashen Steps.
  { id: 'starfennel', name: 'Starfennel', level: 55, rung: 6, use: 'Potions', xpMult: 2.4 },
  // The Orichalcum age's herb: grown at home, and found wild when foraging at Emberfall.
  { id: 'dragonroot', name: 'Dragonroot', level: 80, rung: 9, use: 'Potions', xpMult: 2.4 },
];

/** Gems: a sapphire drops on 1 in 400 actions at tier-3+ mining nodes from Mining 26, guaranteed by the 800th (pity).
 *  Was 1 in 40 until 2026-11-30, which gave about 10 an hour against about 21 needed before the Cobalt age. */
export const SAPPHIRE = { mining: 26, minRung: 3, chance: 1 / 400, pity: 800 };
/** Rubies: 1 in 400 actions at tier-5 mining nodes from Mining 47, guaranteed by the 800th (Gem cutting). */
export const RUBY = { mining: 47, minRung: 5, chance: 1 / 400, pity: 800 };
/** Emeralds (2026-12-03): 1 in 400 actions at tier-4 mining nodes from Mining 36, guaranteed by the 800th. Cut at Crafting 40. */
export const EMERALD = { mining: 36, minRung: 4, chance: 1 / 400, pity: 800 };
/** Diamonds: 1 in 400 actions at tier-7 mining nodes from Mining 64, guaranteed by the 800th. Cut at Crafting 60. */
export const DIAMOND = { mining: 64, minRung: 7, chance: 1 / 400, pity: 800 };
/** A bed yields 12 items. Planting takes 20 s (2026-12-03; was 30, with the same XP). */
export const BED_YIELD = 12;
/** Food crops (potato, wheat, tomato) give 3 per pick; Farming XP is per pick, so it doesn't change (pacing review 2026-11-28). */
export const FOOD_CROP_PER_PICK = 3;
export const PLANT_SECONDS = 20;
/**
 * Fertilised beds (2026-12-03): an upgrade track on the Farm. Each level makes crops grow 3% faster, up to level 10
 * (30%), on top of Bonemeal Beds and spring. Paid in bonemeal and crops dug back into the beds (potatoes for levels
 * 1 to 3, wheat 4 to 6, tomatoes 7 to 10), 20% more each level (2026-12-19; it was 30%, from a higher start). A level opens every 6 Farming levels.
 */
export const FERTILE_MAX = 10;
export const FERTILE_STEP = 0.03;
export const FERTILE_FARMING = 6;
export function fertileCost(n: number): Cost {
  const L = n + 1;
  const crop: ItemId = L <= 3 ? 'potato' : L <= 6 ? 'wheat' : 'tomato';
  return { bonemeal: Math.ceil(6 * 1.2 ** n), [crop]: Math.ceil(15 * 1.2 ** n) };
}
/**
 * Irrigation (2026-12-15): a second upgrade track on the Farm, for iron pipes, which had only the Still. Each level
 * makes crops grow 2% faster (1% until 2026-12-19), up to level 10, adding to Fertilised beds. 20% more a level; one opens every 6 Farming levels.
 */
export const IRRIGATION_MAX = 10;
export const IRRIGATION_STEP = 0.02;
export const IRRIGATION_FARMING = 6;
export const irrigationCost = (n: number): Cost => ({ pipes: Math.ceil(12 * 1.2 ** n), bricks: Math.ceil(8 * 1.2 ** n) });
/** The Plot comes with 3 beds; one more every 8 Farming levels, up to 12. */
export const maxBeds = (farmingLevel: number): number => Math.min(12, 3 + Math.floor(farmingLevel / 8));
export function bedCost(n: number): Cost {
  const g = (b: number) => Math.ceil(b * 1.2 ** n);
  return { planks: g(20), stone: g(20), nails: g(10) };
}

/** Cooking: a dish is one fish serving plus one crop; dish level is the higher of the two. Firepit dishes are fish alone. */
export interface DishDef { id: ItemId; fish: ItemId; crop?: ItemId; level: number; /** Grilled over the Firepit: no crop, burns more, heals less. */ station?: 'firepit'; /** Cooking time × this (default 1): a pie is slower than a hash (Levels and XP: Speeds). */ time?: number; /** XP per cook × this (default 1). */ xpMult?: number }
export const DISHES: DishDef[] = [
  { id: 'grilledShrimp', fish: 'shrimp', level: 1, station: 'firepit', time: 0.8, xpMult: 1 }, // 25% more XP than the other grills (2026-11-30): it carries you to Cooking 5
  // Cooking 12 (2026-12-03; was 20): salmon comes at Fishing 20, and Cooking runs behind, so it sat unused.
  { id: 'grilledSalmon', fish: 'salmon', level: 12, station: 'firepit', time: 0.8, xpMult: 0.8 },
  { id: 'grilledTuna', fish: 'tuna', level: 40, station: 'firepit', time: 0.8, xpMult: 0.8 },
  { id: 'grilledChar', fish: 'lakeChar', level: 50, station: 'firepit', time: 0.8, xpMult: 0.8 },
  { id: 'grilledCrayfish', fish: 'crayfish', level: 60, station: 'firepit', time: 0.8, xpMult: 0.8 },
  { id: 'grilledShark', fish: 'shark', level: 80, station: 'firepit', time: 0.8, xpMult: 0.8 },
  // Level 5 (changed 2026-11-30 from 1) with 25% more XP: grilled shrimp takes you to 5, so Cooking 1 to 15 isn't
  // one level-1 dish all the way (5.2 h of cooking before, 3.7 h now).
  { id: 'shrimpHash', fish: 'shrimp', crop: 'potato', level: 5, time: 0.85, xpMult: 1.12 },
  { id: 'shrimpDumplings', fish: 'shrimp', crop: 'wheat', level: 15, time: 1.25, xpMult: 1.35 },
  { id: 'shrimpPomodoro', fish: 'shrimp', crop: 'tomato', level: 30, xpMult: 1.1 },
  { id: 'salmonHash', fish: 'salmon', crop: 'potato', level: 20, time: 0.85, xpMult: 0.9 },
  { id: 'salmonCroute', fish: 'salmon', crop: 'wheat', level: 20, time: 1.25, xpMult: 1.35 },
  { id: 'salmonTomato', fish: 'salmon', crop: 'tomato', level: 30, xpMult: 1.1 },
  { id: 'tunaCroquettes', fish: 'tuna', crop: 'potato', level: 40, time: 0.85, xpMult: 0.9 },
  { id: 'tunaFlatbread', fish: 'tuna', crop: 'wheat', level: 40, time: 1.25, xpMult: 1.35 },
  { id: 'tunaTomato', fish: 'tuna', crop: 'tomato', level: 40, xpMult: 1.1 },
  { id: 'charRosti', fish: 'lakeChar', crop: 'potato', level: 50, time: 0.85, xpMult: 0.9 },
  { id: 'charPie', fish: 'lakeChar', crop: 'wheat', level: 50, time: 1.25, xpMult: 1.35 },
  { id: 'charCloudberry', fish: 'lakeChar', crop: 'cloudberries', level: 50, xpMult: 1.1 },
  { id: 'crayfishBoil', fish: 'crayfish', crop: 'potato', level: 60, time: 0.85, xpMult: 0.9 },
  { id: 'crayfishPasty', fish: 'crayfish', crop: 'wheat', level: 60, time: 1.25, xpMult: 1.35 },
  { id: 'crayfishTart', fish: 'crayfish', crop: 'cloudberries', level: 60, xpMult: 1.1 },
  { id: 'sharkMash', fish: 'shark', crop: 'potato', level: 80, time: 0.85, xpMult: 0.9 },
  { id: 'sharkPie', fish: 'shark', crop: 'wheat', level: 80, time: 1.25, xpMult: 1.35 },
  { id: 'sharkCloudberry', fish: 'shark', crop: 'cloudberries', level: 80, xpMult: 1.1 },
];

export interface MetalDef { id: 'bronze' | 'iron' | 'steel' | 'titanium' | 'cobalt' | 'mithril' | 'adamantine' | 'orichalcum'; name: string; rung: number; ore: ItemId; bar: ItemId; level: number }
export const METALS: MetalDef[] = [
  { id: 'bronze', name: 'Bronze', rung: 1, ore: 'bronzeOre', bar: 'bronzeBar', level: 1 },
  { id: 'iron', name: 'Iron', rung: 2, ore: 'ironOre', bar: 'ironBar', level: 10 },
  // Steel has no ore of its own: it's iron ore and coal (Tiers: 5 ore and 8 coal per bar).
  { id: 'steel', name: 'Steel', rung: 3, ore: 'ironOre', bar: 'steelBar', level: 20 },
  { id: 'titanium', name: 'Titanium', rung: 4, ore: 'titaniumOre', bar: 'titaniumBar', level: 30 },
  { id: 'cobalt', name: 'Cobalt', rung: 5, ore: 'cobaltOre', bar: 'cobaltBar', level: 40 },
  { id: 'mithril', name: 'Mithril', rung: 6, ore: 'mithrilOre', bar: 'mithrilBar', level: 50 },
  { id: 'adamantine', name: 'Adamantine', rung: 7, ore: 'adamantineOre', bar: 'adamantineBar', level: 60 },
  // Rung 8 (level 70) has no metal; Orichalcum is rung 9 (Tiers).
  { id: 'orichalcum', name: 'Orichalcum', rung: 9, ore: 'orichalcumOre', bar: 'orichalcumBar', level: 80 },
];

/** Signature parts (changed 2026-11-30): 1 bar makes fewer parts at each tier, so buildings priced in parts cost more bars later. */
export interface PartDef { id: ItemId; metal: MetalDef['id']; perBar: number }
export const PARTS: PartDef[] = [
  { id: 'rivets', metal: 'bronze', perBar: 10 },
  { id: 'nails', metal: 'iron', perBar: 8 },
  { id: 'hinges', metal: 'steel', perBar: 5 },
  { id: 'gears', metal: 'titanium', perBar: 4 },
  { id: 'bearings', metal: 'cobalt', perBar: 3 },
  { id: 'springs', metal: 'mithril', perBar: 3 },
  { id: 'plates', metal: 'adamantine', perBar: 3 }, // 3 a bar (2026-12-01, was 2): the Adamantine age ramp
  { id: 'sigils', metal: 'orichalcum', perBar: 2 },
];
const perBar = (id: ItemId): number => PARTS.find((p) => p.id === id)!.perBar;

export const TOOL_NAMES: Record<ToolSlot, string> = { pickaxe: 'Pickaxe', axe: 'Axe', hoe: 'Hoe' };
/** Tool tier → metal. 0 is the Worn starter tool (review #1). */
export const TOOL_TIERS = ['Worn', 'Bronze', 'Iron', 'Steel', 'Titanium', 'Cobalt', 'Mithril', 'Adamantine', 'Orichalcum'] as const;
export const TOOL_BARS = 4; // a new pickaxe or axe costs 4 bars at every tier
/** Tool handles (2026-12-02): a new tool and each +level also take planks, from the era before the metal's, so there's
 *  always wood you can already make when a metal opens. */
export const TOOL_HANDLE_PLANKS = 4;
export const TOOL_WOOD: Record<MetalDef['id'], ItemId> = {
  bronze: 'planks', iron: 'planks', steel: 'planks', titanium: 'hardPlanks', cobalt: 'hardPlanks', mithril: 'exoticPlanks', adamantine: 'exoticPlanks', orichalcum: 'yewPlanks',
};

export type Cost = Partial<Record<ItemId, number>>;

/**
 * Town monuments (2026-12-15): somewhere for old bars, planks and bricks to go. Five in each metal, Bronze to Mithril,
 * and a metal's open once you're two ages past it. Each makes all work 0.2% faster, gives 0.2%
 * more XP in every skill and makes commissions and bounties pay 0.2% more. A bar takes about twice the work
 * of the metal before, so the bars halve each metal: 200 bronze, 100 iron and so on. 15% more for each one in a metal.
 */
export const MONUMENT = { perMetal: 5, metals: 6, step: 0.002, bars: 200, planks: 60, bricks: 60 };
export const MONUMENTS_MAX = MONUMENT.perMetal * MONUMENT.metals;
/** What n monuments add to work speed, XP and commission pay alike. */
export const monumentBonus = (n: number | undefined): number => MONUMENT.step * (n ?? 0);
/** The metal of monument n + 1. */
export const monumentMetal = (n: number): MetalDef => METALS[Math.floor(n / MONUMENT.perMetal)];
export function monumentCost(n: number): Cost {
  const i = Math.floor(n / MONUMENT.perMetal), m = METALS[i], grow = 1.15 ** (n % MONUMENT.perMetal);
  return { [m.bar]: Math.ceil((MONUMENT.bars / 2 ** i) * grow), [TOOL_WOOD[m.id]]: Math.ceil(MONUMENT.planks * grow), bricks: Math.ceil(MONUMENT.bricks * grow) };
}

export type BuildingId = 'furnace' | 'anvil' | 'sawpit' | 'plot' | 'dock' | 'firepit' | 'kitchen' | 'bench' | 'still' | 'sanctum' | 'masons';
export interface BuildingDef {
  id: BuildingId; name: string; desc: string; cost: Cost; requires?: BuildingId;
  /** Skill levels needed to build it (Skills and unlocks). */
  skills?: Partial<Record<SkillId, number>>;
}
// Review #1: the Furnace needs no metal, so the bootstrap isn't circular.
export const BUILDINGS: BuildingDef[] = [
  { id: 'furnace', name: 'Furnace', desc: 'Smelt ore into bars and burn charcoal. Opens Smithing.', cost: { stone: 30, clay: 20, softwood: 20 } },
  { id: 'sawpit', name: 'Sawpit', desc: 'Saw logs into planks. Construction trains here.', cost: { stone: 20, softwood: 30 } },
  { id: 'anvil', name: 'Anvil', desc: 'Forge bars into parts and tools.', cost: { stone: 40, bronzeBar: 3, planks: 10 }, requires: 'furnace' },
  // Iron age (Skills and unlocks): Plot (nails and planks), Dock (nails and flax cord, Farming 5).
  { id: 'plot', name: 'Farm', desc: 'Three plots to grow crops in. Opens Farming.', cost: { nails: 50, planks: 40, stone: 40 }, skills: { mining: 10, smithing: 10, woodcutting: 5 } },
  { id: 'dock', name: 'Dock', desc: 'Opens Fishing.', cost: { nails: 80, cord: 20, planks: 40 }, skills: { farming: 5 }, requires: 'plot' },
  // Steel age: Kitchen (steel hinges, bricks, planks).
  { id: 'firepit', name: 'Firepit', desc: 'Opens Cooking: grill fish over an open fire. It burns more than a kitchen, and fish alone is a plain meal.', cost: { stone: 30, clay: 10, softwood: 20 }, skills: {}, requires: 'dock' },
  { id: 'kitchen', name: 'Kitchen', desc: 'Opens Cooking. Hirelings eat your food instead of eating at the Inn.', cost: { hinges: 16, bricks: 40, planks: 60 }, skills: { smithing: 20 }, requires: 'dock' },
  // Iron age (moved from Steel, review #38): Bench (iron bars and planks, Construction 5). Opens Crafting.
  { id: 'bench', name: 'Bench', desc: 'Opens Crafting: packs, jewellery, gem cutting and rings.', cost: { ironBar: 4, planks: 30 }, skills: { construction: 5 }, requires: 'anvil' },
  // Still (iron pipes, Farming 10). Opens Herblore.
  { id: 'still', name: 'Still', desc: 'Opens Herblore: brew herbs into potions.', cost: { pipes: 20, planks: 30, stone: 30 }, skills: { farming: 10 }, requires: 'plot' },
  // Titanium age: the Sanctum (firebricks, titanium gears and a cut sapphire; you need a Hauler's Ring, and keep it since 2026-12-05). Opens Magic.
  { id: 'sanctum', name: 'Sanctum', desc: "Opens Magic: enchant tools, tackle, packs, combat gear and rings with surplus raw materials. Needs a Hauler's Ring (you keep it).", cost: { firebricks: 30, gears: 20, cutSapphire: 1 }, skills: { crafting: 30, construction: 20 } },
  // Titanium age (Skills and unlocks): the Training Yard (titanium bars, firebricks, Cooking 10, a weapon). Opens combat.
  // Mason's yard (2026-12-01): cuts quarry stone into blocks, the stone for the area builds and the later projects.
  { id: 'masons', name: "Mason's yard", desc: 'Cut quarry stone into square blocks. Slow work, but the blocks keep, and the later builds need them.', cost: { stone: 60, planks: 30, bronzeBar: 4 }, skills: { construction: 12 }, requires: 'sawpit' },
  // Workshop: global hireling upgrades (Tool Racks, Harnesses, Mentors).
];

/**
 * Gear (Smithing recipes, Gear): weapon 8 bars, body 8, shield 5, helm 3 at every tier (2026-12-14; it was 10, 8, 4
 * and 2: the sword cost most and mattered least once armour for the area came in), plus 25% of the previous
 * tier's bars for the same piece. Forging takes one Smithing action per bar and gives one action's XP per bar, so
 * gear is a bar sink that trains Smithing at the usual pace. Ages open with age projects, not gear sets (Tiers, Age projects).
 */
export const GEAR_PIECES = [
  { slot: 'Weapon', bars: 8 }, { slot: 'Body', bars: 8 }, { slot: 'Shield', bars: 5 }, { slot: 'Helm', bars: 3 },
] as const;
export const gearItem = (metal: MetalDef['id'], slot: string) => `${metal}${slot}` as ItemId;
/** The pieces that take a cut gem from Cobalt up (2026-12-14). */
export const GEMMED: readonly string[] = ['Weapon', 'Body'];

/** Leather straps and padding in each platebody from Steel up (2026-12-16). Not before: iron armour is what you wear to hunt boars. */
export const BODY_LEATHER = 2;
export const BODY_LEATHER_RUNG = 3;

/** Soft gates: where a piece needs a cut gem, three rough (uncut) gems also work. */
export const ROUGH_GEMS_PER_CUT = 3;
/** ...and a heavier setting: 1.5x the piece's bars, so brute force costs main-line time (about 12 more bars a set). */
export const ROUGH_BAR_MULT = 1.5;

/** Weapons and armour give 20% more XP than the same time on parts (Levels and XP: Speeds). */
export const GEAR_XP = 1.2;

function gearRecipes(): RecipeDef[] {
  const out: RecipeDef[] = [];
  METALS.forEach((m, i) => {
    const prev = i > 0 ? METALS[i - 1] : null;
    for (const p of GEAR_PIECES) {
      const inputs: Cost = { [m.bar]: p.bars };
      if (prev) inputs[prev.bar] = p.bars * 0.25;
      // Tiers: from Cobalt up, a cut gem in the sword and the platebody: a sapphire at Cobalt, a ruby at Mithril, a diamond
      // at Adamantine (plan, 2026-11-29; every piece took one until 2026-12-14, so a helm cost as many diamonds as a sword).
      const gemmed = m.rung >= 5 && GEMMED.includes(p.slot);
      const gem = m.rung >= 7 ? { cut: 'cutDiamond', rough: 'diamond', name: 'diamonds' } as const
        : m.rung >= 6 ? { cut: 'cutRuby', rough: 'ruby', name: 'rubies' } as const : { cut: 'cutSapphire', rough: 'sapphire', name: 'sapphires' } as const;
      if (gemmed) inputs[gem.cut] = 1;
      if (p.slot === 'Body' && m.rung >= BODY_LEATHER_RUNG) inputs.leather = BODY_LEATHER;
      const item = gearItem(m.id, p.slot);
      out.push({
        id: `gear-${m.id}-${p.slot.toLowerCase()}`, name: `Forge ${ITEMS[item].name}`, skill: 'smithing', station: 'anvil',
        level: m.level, rung: m.rung, base: 12 * p.bars, inputs, outputs: { [item]: 1 }, xpMult: p.bars * GEAR_XP,
        trial: prev?.id, group: 'gear',
      });
      // Soft gates: a side skill never blocks the main line. Without Crafting to cut the gem, three rough ones will do.
      if (gemmed) {
        const rough: Cost = { ...inputs };
        delete rough[gem.cut];
        rough[gem.rough] = ROUGH_GEMS_PER_CUT;
        rough[m.bar] = p.bars * ROUGH_BAR_MULT; // a rough gem needs a heavier setting
        out.push({
          id: `gear-${m.id}-${p.slot.toLowerCase()}-rough`, name: `Forge ${ITEMS[item].name} (rough ${gem.name})`, skill: 'smithing', station: 'anvil',
          level: m.level, rung: m.rung, base: 12 * p.bars, inputs: rough, outputs: { [item]: 1 }, xpMult: p.bars * GEAR_XP,
          trial: prev?.id, group: 'gear',
        });
      }
    }
  });
  return out;
}

/**
 * Repeatable actions at a station. Time = base × 1.2^(rung−1) ÷ workbench speed; XP = xpPerAction(rung) × xpMult.
 * Smelting follows the Tiers table: each action makes 1 / 2^(rung−1) of a bar.
 */
export interface RecipeDef {
  id: string; name: string; skill: 'smithing' | 'construction' | 'farming' | 'crafting' | 'herblore'; station: BuildingId;
  level: number; rung: number; base: number; inputs: Cost; outputs: Cost; xpMult?: number; note?: string;
  /** Smelting: heats per bar. The recipe is one heat (a slice of a bar); the UI shows the whole bar. */
  heats?: number;
  /** A metal's age that must be open first: its age project built (Tiers, Age projects). Still called a trial in saves. */
  trial?: MetalDef['id'];
  group?: 'gear';
  /** Herblore: brewing makes potion doses by formula instead of a fixed output (herb tier). */
  brewTier?: number;
  /** Herblore: a brew with a second ingredient makes this many times the doses. */
  brewMult?: number;
  /** Herblore: which potion it brews, and at which strength (0 to 3). Without these a brew makes plain doses. */
  potion?: BuffId; strength?: number;
  /** Hidden until you've found this item for the first time (combat signature drops). */
  needsFound?: ItemId;
}
/**
 * Each buff opens at its own Herblore level, spread over the first 30, and each of its four tiers has its own level
 * too (2026-12-02; every buff used to open at 1 and share tiers at 1, 30, 50 and 70). The strongest buffs come last
 * at each step: Harvest, then Learning, Burden and Haste, with Fury (combat only) in between. Something new about
 * few levels: tier II from 20 to 35, tier III from 40 to 56, tier IV from 62 to 86 (moved earlier 2026-12-02).
 */
export const BUFFS: { id: BuffId; name: string; effect: string; herblore: number; tiers: [number, number, number, number] }[] = [
  { id: 'learning', name: 'Learning', effect: 'XP', herblore: 1, tiers: [1, 24, 44, 68] },
  { id: 'harvest', name: 'Harvest', effect: 'gather yield', herblore: 8, tiers: [8, 20, 40, 62] },
  { id: 'haste', name: 'Haste', effect: 'action speed', herblore: 15, tiers: [15, 33, 56, 86] },
  { id: 'burden', name: 'Burden', effect: 'pack size', herblore: 22, tiers: [22, 28, 48, 74] },
  { id: 'fury', name: 'Fury', effect: 'accuracy and max hit in combat', herblore: 30, tiers: [30, 35, 52, 80] },
];
/**
 * Potions (2026-12-14): a herb and a second ingredient. The herb sets the strength, and the second ingredient sets which
 * potion it is. A herb alone makes plain doses. These took over from the fortified brews: 25% more doses than a plain
 * brew, and one drop lasts 5 brews. Berries are foraged, so Learning needs no fighting.
 */
export const POTION_EXTRA: Record<BuffId, { item: ItemId; n: number }> = {
  learning: { item: 'berries', n: 1 }, harvest: { item: 'bones', n: 0.2 }, haste: { item: 'wolfFang', n: 0.2 },
  burden: { item: 'boarHide', n: 0.2 }, fury: { item: 'goblinEar', n: 0.2 },
};
/**
 * Keep stocked (2026-12-14): a herbalist tops a potion up once there are fewer hours of it left than the first number, and
 * stops at the second. For a missing drop they go and look: one drop a trip (or 3 berries), about 15 minutes for a hireling
 * at half your speed. You get about 15 drops an hour by fighting.
 */
export const POTION_LOW_H = 4;
export const POTION_FULL_H = 8;
export const SCAVENGE_S = 450;
export const SCAVENGE_BERRIES = 3;
/** Herbs left for those potions when a herbalist brews plain doses. */
export const POTION_HERBS_KEPT = 10;
export interface PotionHerb { id: ItemId; level: number; rung: number; brewTier: number; strength: number }
export const POTION_HERBS: PotionHerb[] = [
  { id: 'glimmerleaf', level: 1, rung: 2, brewTier: 2, strength: 0 },
  { id: 'marshmint', level: 15, rung: 4, brewTier: 3, strength: 1 },
  { id: 'emberthyme', level: 30, rung: 5, brewTier: 4, strength: 1 },
  { id: 'starfennel', level: 50, rung: 7, brewTier: 6, strength: 2 },
  { id: 'dragonroot', level: 70, rung: 10, brewTier: 9, strength: 3 },
];
export const STRENGTHS = ['I', 'II', 'III', 'IV'] as const;
export const potionRecipeId = (herb: ItemId, potion: BuffId): string => `potion-${potion}-${herb}`;
function potionRecipes(): RecipeDef[] {
  return POTION_HERBS.flatMap((h) => BUFFS.map((b): RecipeDef => ({
    id: potionRecipeId(h.id, b.id), name: `${b.name} potion ${STRENGTHS[h.strength]}`, skill: 'herblore', station: 'still',
    level: Math.max(h.level, b.tiers[h.strength]), rung: h.rung, base: 15, inputs: { [h.id]: 1, [POTION_EXTRA[b.id].item]: POTION_EXTRA[b.id].n },
    outputs: { doses: 1 }, xpMult: 2, brewTier: h.brewTier, brewMult: 1.25, potion: b.id, strength: h.strength,
    needsFound: b.id === 'learning' ? undefined : POTION_EXTRA[b.id].item,
  })));
}
export const RECIPES: RecipeDef[] = [
  // Smelting (changed 2026-11-30): shown as whole bars over heats. Ore per bar is rounded to an easy number
  // (Tiers: 1, 2, 5, 12, 30, 75, 200, 1,200; each within 4% of the old 2.5x-a-tier curve).
  { id: 'smelt-bronze', name: 'Smelt Bronze bar', skill: 'smithing', station: 'furnace', level: 1, rung: 1, base: 12, inputs: { bronzeOre: 1, charcoal: 1 }, outputs: { bronzeBar: 1 } },
  { id: 'smelt-iron', name: 'Smelt Iron bar', skill: 'smithing', station: 'furnace', level: 10, rung: 2, base: 12, inputs: { ironOre: 2 / 2, charcoal: 1 }, outputs: { ironBar: 1 / 2 }, heats: 2, trial: 'bronze' },
  // The kiln burns a batch of 5 logs into 5 charcoal: the Bronze and Iron ages' fuel (1 per Bronze bar, 2 per Iron bar).
  { id: 'charcoal', name: 'Burn charcoal', skill: 'smithing', station: 'furnace', level: 1, rung: 1, base: 10, inputs: { softwood: 5 }, outputs: { charcoal: 5 }, note: 'Fuel for Bronze and Iron.' },
  { id: 'forge-rivets', name: 'Forge Bronze rivets', skill: 'smithing', station: 'anvil', level: 1, rung: 1, base: 12, inputs: { bronzeBar: 1 }, outputs: { rivets: perBar('rivets') } },
  { id: 'smelt-steel', name: 'Smelt Steel bar', skill: 'smithing', station: 'furnace', level: 20, rung: 3, base: 12, inputs: { ironOre: 5 / 4, coal: 2 }, outputs: { steelBar: 1 / 4 }, heats: 4, trial: 'iron' },
  // Tiers: Titanium is 8 heats of 12/8 ore and 16/8 coal, 20.7 s each.
  { id: 'smelt-titanium', name: 'Smelt Titanium bar', skill: 'smithing', station: 'furnace', level: 30, rung: 4, base: 12, inputs: { titaniumOre: 12 / 8, coal: 2 }, outputs: { titaniumBar: 1 / 8 }, heats: 8, trial: 'steel' },
  // Tiers: Cobalt is 16 heats of 30/16 ore and 48/16 coal, 24.9 s each.
  { id: 'smelt-cobalt', name: 'Smelt Cobalt bar', skill: 'smithing', station: 'furnace', level: 40, rung: 5, base: 12, inputs: { cobaltOre: 30 / 16, coal: 3 }, outputs: { cobaltBar: 1 / 16 }, heats: 16, trial: 'titanium' },
  // Tiers: Mithril is 32 heats of 75/32 ore and 96/32 coal, 29.9 s each (about 16 minutes a bar).
  { id: 'smelt-mithril', name: 'Smelt Mithril bar', skill: 'smithing', station: 'furnace', level: 50, rung: 6, base: 12, inputs: { mithrilOre: 75 / 32, coal: 3 }, outputs: { mithrilBar: 1 / 32 }, heats: 32, trial: 'cobalt' },
  // Tiers: Adamantine is 64 heats of 200/64 ore and 256/64 coal, 35.8 s each (about 38 minutes a bar).
  { id: 'smelt-adamantine', name: 'Smelt Adamantine bar', skill: 'smithing', station: 'furnace', level: 60, rung: 7, base: 12, inputs: { adamantineOre: 200 / 64, coal: 4 }, outputs: { adamantineBar: 1 / 64 }, heats: 64, trial: 'mithril' },
  // Tiers: Orichalcum is 256 heats of 1,200/256 scrap and 1,280/256 coal, 51.6 s each (about 3.7 hours a bar).
  { id: 'smelt-orichalcum', name: 'Smelt Orichalcum bar', skill: 'smithing', station: 'furnace', level: 80, rung: 9, base: 12, inputs: { orichalcumOre: 1200 / 256, coal: 5 }, outputs: { orichalcumBar: 1 / 256 }, heats: 256, trial: 'adamantine' },
  // The Last Seam: orichalcum as ore. Clean ore smelts in 64 heats with 400 coal (about 1.1 hours a bar, against 3.7
  // from scrap): the age's payoff, since the Last Seam's builds need dozens of bars (balance estimate, 2026-11-30).
  { id: 'smelt-seam', name: 'Smelt Orichalcum bar from seam ore', skill: 'smithing', station: 'furnace', level: 85, rung: 10, base: 12, inputs: { seamOre: 200 / 64, coal: 400 / 64 }, outputs: { orichalcumBar: 1 / 64 }, heats: 64, trial: 'orichalcum' },
  { id: 'forge-sigils', name: 'Forge Orichalcum sigils', skill: 'smithing', station: 'anvil', level: 80, rung: 9, base: 12, inputs: { orichalcumBar: 1 }, outputs: { sigils: perBar('sigils') }, trial: 'adamantine' },
  { id: 'forge-plates', name: 'Forge Adamantine plates', skill: 'smithing', station: 'anvil', level: 60, rung: 7, base: 12, inputs: { adamantineBar: 1 }, outputs: { plates: perBar('plates') }, trial: 'mithril' },
  { id: 'forge-springs', name: 'Forge Mithril springs', skill: 'smithing', station: 'anvil', level: 50, rung: 6, base: 12, inputs: { mithrilBar: 1 }, outputs: { springs: perBar('springs') }, trial: 'cobalt' },
  { id: 'forge-bearings', name: 'Forge Cobalt bearings', skill: 'smithing', station: 'anvil', level: 40, rung: 5, base: 12, inputs: { cobaltBar: 1 }, outputs: { bearings: perBar('bearings') }, trial: 'titanium' },
  { id: 'forge-gears', name: 'Forge Titanium gears', skill: 'smithing', station: 'anvil', level: 30, rung: 4, base: 12, inputs: { titaniumBar: 1 }, outputs: { gears: perBar('gears') }, trial: 'steel' },
  // Clay recipes, fired in the Smithing furnace.
  { id: 'bake-bricks', name: 'Fire bricks', skill: 'smithing', station: 'furnace', level: 1, rung: 1, base: 12, inputs: { clay: 2, charcoal: 1 }, outputs: { bricks: 1 }, xpMult: 1.4 },
  { id: 'mix-fireclay', name: 'Mix fire clay', skill: 'smithing', station: 'furnace', level: 30, rung: 4, base: 8, inputs: { clay: 4, titaniumOre: 1 }, outputs: { fireClay: 4 }, xpMult: 0.8, trial: 'steel' },
  { id: 'fire-firebricks', name: 'Fire firebricks', skill: 'smithing', station: 'furnace', level: 30, rung: 4, base: 14, inputs: { fireClay: 2, coal: 1 }, outputs: { firebricks: 1 }, xpMult: 1.8, trial: 'steel' },
  { id: 'forge-hinges', name: 'Forge Steel hinges', skill: 'smithing', station: 'anvil', level: 20, rung: 3, base: 12, inputs: { steelBar: 1 }, outputs: { hinges: perBar('hinges') }, trial: 'iron' },
  { id: 'forge-nails', name: 'Forge Iron nails', skill: 'smithing', station: 'anvil', level: 10, rung: 2, base: 12, inputs: { ironBar: 1 }, outputs: { nails: perBar('nails') }, trial: 'bronze' },
  // Sawing (changed 2026-11-30): whole logs and planks. A saw of n logs takes n log-times and gives n logs' XP,
  // close to the doc's 0.8-per-rung plank ratio (hardwood exact, teak and yew 2% dearer, ironwood 5%).
  // Cut stone (2026-12-01): 4 quarry stone a block, slow. Construction trains here too.
  { id: 'cut-stone', name: 'Cut stone blocks', skill: 'construction', station: 'masons', level: 12, rung: 3, base: 24, inputs: { stone: 4 }, outputs: { cutStone: 1 }, xpMult: 3 },
  // Late masonry (2026-12-01): the same blocks cut to a finer standard, for Construction 80 to 99.
  { id: 'fine-cut-stone', name: 'Fine-cut stone blocks', skill: 'construction', station: 'masons', level: 80, rung: 9, base: 30, inputs: { stone: 8, firebricks: 1 }, outputs: { cutStone: 1 }, xpMult: 4 },
  { id: 'keystone', name: 'Cut keystones', skill: 'construction', station: 'masons', level: 90, rung: 10, base: 36, inputs: { stone: 12, firebricks: 2 }, outputs: { cutStone: 1 }, xpMult: 5 },
  { id: 'saw-softwood', name: 'Saw Softwood planks', skill: 'construction', station: 'sawpit', level: 1, rung: 1, base: 10, inputs: { softwood: 1 }, outputs: { planks: 1 } },
  // Woodcutting: the plank ratio is 0.8 per rung after rung 2.
  { id: 'saw-hardwood', name: 'Saw Hardwood planks', skill: 'construction', station: 'sawpit', level: 15, rung: 3, base: 60, inputs: { hardwood: 5 }, outputs: { hardPlanks: 4 }, xpMult: 6 },
  { id: 'saw-exotic', name: 'Saw Teak planks', skill: 'construction', station: 'sawpit', level: 35, rung: 5, base: 20, inputs: { exotic: 2 }, outputs: { exoticPlanks: 1 }, xpMult: 2.2 },
  { id: 'saw-ironwood', name: 'Saw Ironwood planks', skill: 'construction', station: 'sawpit', level: 60, rung: 8, base: 54, inputs: { ironwood: 4 }, outputs: { ironwoodPlanks: 1 }, xpMult: 7 },
  { id: 'saw-yew', name: 'Saw Yew planks', skill: 'construction', station: 'sawpit', level: 45, rung: 6, base: 60, inputs: { yew: 5 }, outputs: { yewPlanks: 2 }, xpMult: 7 },
  { id: 'smelt-silver', name: 'Smelt Silver bar', skill: 'smithing', station: 'furnace', level: 14, rung: 2, base: 12, inputs: { silverOre: 2, charcoal: 1 }, outputs: { silverBar: 1 }, xpMult: 1.2 },
  { id: 'smelt-gold', name: 'Smelt Gold bar', skill: 'smithing', station: 'furnace', level: 38, rung: 4, base: 12, inputs: { goldOre: 2, coal: 2 }, outputs: { goldBar: 1 }, xpMult: 1.3 },
  { id: 'forge-pipes', name: 'Forge Iron pipes', skill: 'smithing', station: 'anvil', level: 10, rung: 2, base: 12, inputs: { ironBar: 1 }, outputs: { pipes: 4 }, trial: 'bronze' },
  // Crafting at the Bench: about 15 s × 1.2^(rung−1); cord is quicker, gold and gems slower (Levels and XP: Speeds).
  { id: 'bench-cord', name: 'Spin cord at the Bench', skill: 'crafting', station: 'bench', level: 1, rung: 1, base: 10, inputs: { flax: 1 }, outputs: { cord: 1 } },
  // Silver jewelry trains Crafting from level 1, so it isn't limited by how fast flax grows (review #38).
  { id: 'silver-jewelry', name: 'Craft silver jewellery', skill: 'crafting', station: 'bench', level: 1, rung: 2, base: 15, inputs: { silverBar: 1 }, outputs: { silverJewelry: 1 }, xpMult: 4 },
  // Fibers: hemp twists into rope at 0.8:1. Rubies are cut at Crafting 50.
  { id: 'twist-rope', name: 'Twist hemp rope', skill: 'crafting', station: 'bench', level: 25, rung: 4, base: 60, inputs: { hemp: 5 }, outputs: { rope: 4 }, xpMult: 6 },
  { id: 'cut-diamond', name: 'Cut a diamond', skill: 'crafting', station: 'bench', level: 60, rung: 7, base: 40, inputs: { diamond: 1 }, outputs: { cutDiamond: 1 }, xpMult: 14 },
  { id: 'cut-emerald', name: 'Cut an emerald', skill: 'crafting', station: 'bench', level: 40, rung: 5, base: 24, inputs: { emerald: 1 }, outputs: { cutEmerald: 1 }, xpMult: 7 },
  { id: 'cut-ruby', name: 'Cut a ruby', skill: 'crafting', station: 'bench', level: 50, rung: 6, base: 30, inputs: { ruby: 1 }, outputs: { cutRuby: 1 }, xpMult: 9 },
  // Lures (Crafting 20): a mid-level Crafting item. Owning one makes fishing frenzies likelier; each frenzy uses one.
  { id: 'craft-lures', name: 'Craft silver lures', skill: 'crafting', station: 'bench', level: 20, rung: 3, base: 15, inputs: { silverBar: 1, cord: 2 }, outputs: { lures: 5 }, xpMult: 3, note: 'More fishing frenzies at bite time.' },
  { id: 'cut-sapphire', name: 'Cut a sapphire', skill: 'crafting', station: 'bench', level: 30, rung: 4, base: 20, inputs: { sapphire: 1 }, outputs: { cutSapphire: 1 }, xpMult: 5 },
  // Set gems (2026-12-01): a cut gem in gold makes two pieces of gold jewelry, for Crafting 70 to 99.
  { id: 'set-sapphire', name: 'Set a sapphire in gold', skill: 'crafting', station: 'bench', level: 70, rung: 8, base: 30, inputs: { goldBar: 1, cutSapphire: 1 }, outputs: { goldJewelry: 2 }, xpMult: 8 },
  { id: 'set-ruby', name: 'Set a ruby in gold', skill: 'crafting', station: 'bench', level: 80, rung: 9, base: 30, inputs: { goldBar: 1, cutRuby: 1 }, outputs: { goldJewelry: 2 }, xpMult: 9 },
  { id: 'set-diamond', name: 'Set a diamond in gold', skill: 'crafting', station: 'bench', level: 90, rung: 10, base: 30, inputs: { goldBar: 1, cutDiamond: 1 }, outputs: { goldJewelry: 2 }, xpMult: 10 },
  { id: 'gold-jewelry', name: 'Craft gold jewellery', skill: 'crafting', station: 'bench', level: 38, rung: 4, base: 20, inputs: { goldBar: 1 }, outputs: { goldJewelry: 1 }, xpMult: 4 },
  // Herblore at the Still: dosesPerHerb = (0.5 + 0.01 × Herblore level) × 1.2^(herb tier − 1).
  { id: 'brew-glimmerleaf', name: 'Brew glimmerleaf', skill: 'herblore', station: 'still', level: 1, rung: 2, base: 10, inputs: { glimmerleaf: 1 }, outputs: { doses: 1 }, brewTier: 2 },
  { id: 'brew-dragonroot', name: 'Brew dragonroot', skill: 'herblore', station: 'still', level: 70, rung: 9, base: 16, inputs: { dragonroot: 1 }, outputs: { doses: 1 }, xpMult: 2, brewTier: 9 },
  { id: 'brew-starfennel', name: 'Brew starfennel', skill: 'herblore', station: 'still', level: 50, rung: 6, base: 14, inputs: { starfennel: 1 }, outputs: { doses: 1 }, xpMult: 1.6, brewTier: 6 },
  // Marshmint (2026-12-03): brewed from Herblore 15.
  { id: 'brew-marshmint', name: 'Brew marshmint', skill: 'herblore', station: 'still', level: 15, rung: 3, base: 12, inputs: { marshmint: 1 }, outputs: { doses: 1 }, xpMult: 1.2, brewTier: 3 },
  { id: 'brew-emberthyme', name: 'Brew emberthyme', skill: 'herblore', station: 'still', level: 30, rung: 4, base: 12, inputs: { emberthyme: 1 }, outputs: { doses: 1 }, xpMult: 1.3, brewTier: 4 },
  // Combat drops (Combat: signature drops). Hides tan into leather; bones grind into bonemeal.
  { id: 'tan-leather', name: 'Tan leather', skill: 'crafting', station: 'bench', level: 10, rung: 2, base: 15, inputs: { boarHide: 1 }, outputs: { leather: 1 }, xpMult: 3, needsFound: 'boarHide' },
  { id: 'grind-bonemeal', name: 'Grind bonemeal', skill: 'farming', station: 'plot', level: 1, rung: 1, base: 12, inputs: { bones: 1 }, outputs: { bonemeal: 1 }, needsFound: 'bones' },
  ...potionRecipes(),
  ...gearRecipes(),
];
// Recipe names read as a sentence (2026-12-06): "Smelt steel bar", "Forge cobalt sword (rough sapphires)", with only
// the verb capitalised (buildings keep theirs: "at the Bench"), as item names are lowercase in sentences elsewhere.
for (const r of RECIPES) {
  if (r.potion) continue; // "Haste potion II" keeps its numeral
  const i = r.name.indexOf(' ');
  if (i > 0) r.name = r.name.slice(0, i) + r.name.slice(i).toLowerCase().replace(/the bench/, 'the Bench');
}

/**
 * Hireling chains: a hireling keeps a whole production chain going by doing whichever step is short, instead of
 * stopping when one job's inputs run out. They work 10% slower (walking between stations, swapping tools) and
 * only work toward a stock target, so a hand-managed specialist is still best when you're watching.
 */
export type ChainId = 'kitchen' | 'make' | 'metal' | 'wood' | 'food' | 'craft' | 'herb' | 'gather' | 'magic'; // the last seven are trades (trades.ts)
export interface ChainDef { id: ChainId; name: string; desc: string; station?: BuildingId }
export const CHAINS: ChainDef[] = [
  { id: 'kitchen', name: 'Kitchen hand', desc: 'Tends the farm, fishes and cooks to keep about a day of meals for the crew.', station: 'kitchen' },
  { id: 'make', name: 'Making', desc: 'Gathers and makes everything the product needs, up to the stock you set.' },
];
/** Where a make job stops by default: bars and parts 100, planks 200, gear 5, dishes 50 (you can change it). */
export const BAR_TARGET = 100;
export const PLANK_TARGET = 200;
export const GEAR_TARGET = 5;
export const DISH_TARGET = 50;

/** Finished goods the commission board can ask for. Raw items and bars are not sold. */
export const SELLABLE: ItemId[] = [
  'planks', 'rivets', 'nails', 'hinges', 'hardPlanks', 'gears', 'bricks', 'firebricks',
  'bronzeWeapon', 'bronzeBody', 'bronzeShield', 'bronzeHelm',
  'ironWeapon', 'ironBody', 'ironShield', 'ironHelm',
  'steelWeapon', 'steelBody', 'steelShield', 'steelHelm',
  'titaniumWeapon', 'titaniumBody', 'titaniumShield', 'titaniumHelm',
  'bearings', 'exoticPlanks', 'rope', 'lures', 'cobaltWeapon', 'cobaltBody', 'cobaltShield', 'cobaltHelm', 'tunaCroquettes', 'tunaFlatbread', 'tunaTomato',
  'sigils', 'ironwoodPlanks', 'orichalcumWeapon', 'orichalcumBody', 'orichalcumShield', 'orichalcumHelm', 'sharkMash', 'sharkPie', 'sharkCloudberry',
  'plates', 'adamantineWeapon', 'adamantineBody', 'adamantineShield', 'adamantineHelm', 'crayfishBoil', 'crayfishPasty', 'crayfishTart',
  'springs', 'yewPlanks', 'mithrilWeapon', 'mithrilBody', 'mithrilShield', 'mithrilHelm', 'charRosti', 'charPie', 'charCloudberry',
  'silverJewelry', 'goldJewelry', 'cord', 'shrimpHash', 'shrimpDumplings', 'shrimpPomodoro', 'salmonHash', 'salmonCroute', 'salmonTomato',
];

/** Town projects: one-time builds paid in crowns and materials (Town: town projects). */
export type ProjectId = 'foreman' | 'yard' | 'workshop' | 'trophyHall' | 'marketHall' | 'smithy' | 'blastFurnace' | 'bridge' | 'bunkhouse' | 'bunkhouse2' | 'ferry' | 'highPass' | 'ashRoad' | 'gorgeBridge' | 'bunkhouse3' | 'oldWay' | 'oldForge'
  | 'quarrySteps' | 'hillTrack' | 'coalChute' | 'cliffHoist' | 'slipway' | 'lakeJetty' | 'ventCovers' | 'ropeWalks' | 'harbourCrane' | 'shaftProps'
  | 'hallCook' | 'hallHerb' | 'hallNet' | 'hallRune' | 'hallGuard' | 'hallSlag';
export interface ProjectDef { id: ProjectId; name: string; desc: string; crowns: number; items: Cost; construction: number; /** Another project that must come first. */ requires?: ProjectId; /** A tier trial that must be done first. */ trial?: MetalDef['id']; /** Something you must find by exploring first. */ discovery?: string; /** Leadership needed. */ leadership?: number; /** An age gate: building it finishes that metal's quest and opens the next age (design doc: Tiers, Age projects). */ gate?: MetalDef['id'] | 'lastSeam'; /** Smithing needed. */ smithing?: number; /** Outside the valley, an age project appears only once this area's outpost is built (2026-11-29). */ outpost?: number;
  /** An area build (2026-12-01): gathering in this area is AREA_BUILD_SPEED faster and trips there AREA_BUILD_TRIP shorter. */ area?: number;
  /** A hall of Emberfall (halls.ts, 2026-12-19): the skill level it asks for, or the guardians to beat, and what it does once restored. */
  hall?: { skill?: [SkillId, number]; kills?: number; gives: string } }
export const PROJECTS: ProjectDef[] = [
  // Hirelings: with a foreman, a hireling told to make something gathers and makes everything it needs.
  { id: 'foreman', name: "The foreman's office", desc: 'A foreman plans the work. A hireling told to make something now gathers and makes everything it needs, up to the stock you set.', crowns: 600, items: { planks: 60, bricks: 40, rivets: 40 }, construction: 5, leadership: 10 },
  // Town projects since 2026-12-02 (they were Camp buildings): same costs. The Training Yard still needs the Kitchen,
  // Cooking 5 and a weapon to train with (town.ts projectLock); the Workshop's upgrades are on the Crew tab.
  { id: 'yard', name: 'Training yard', desc: 'Opens the deeper hunting grounds (area 3 on), and its cots halve the time you need to rest between fights.', crowns: 0, items: { titaniumBar: 6, firebricks: 20, hardPlanks: 30 }, construction: 20 }, // Construction 20 (2026-12-03; was 1): a bit past the river bridge's 15, like the bunkhouse
  { id: 'workshop', name: 'Workshop', desc: 'Upgrades for every hireling, on the Crew tab: Tool Racks (speed), Harnesses (carry), Mentors (rate).', crowns: 0, items: { hardPlanks: 40, hinges: 20, bricks: 40 }, construction: 15 },
  { id: 'trophyHall', name: 'Trophy hall', desc: 'Display each full gear set you forge.', crowns: 1000, items: { planks: 40, stone: 80, bricks: 20 }, construction: 5 },
  { id: 'marketHall', name: 'Market hall', desc: 'Every morning one extra commission is posted as a rush order: 1.5× reward, gone at evening.', crowns: 1500, items: { planks: 60, stone: 100, nails: 30, bricks: 40 }, construction: 10 },
  // Age projects: each age opens with a big build from the current metal's bars and part (design doc: Tiers, Age projects).
  { id: 'smithy', name: 'The smithy', desc: 'A proper forge with a chimney, hot enough for the rust-red ore in the hills.', crowns: 0, items: { bronzeBar: 30, rivets: 40, planks: 60, bricks: 40, stone: 100 }, construction: 1, smithing: 8, gate: 'bronze' },
  { id: 'blastFurnace', name: 'The blast furnace', desc: 'A tall furnace that burns coal, hot enough to work iron into something harder.', crowns: 400, items: { ironBar: 40, nails: 80, planks: 60, bricks: 60 }, construction: 10, smithing: 18, gate: 'iron' },
  { id: 'bridge', name: 'River bridge', desc: 'Crosses the river and leaves the valley for the Saltreach, where the black sand under the sea cliffs is heavy with ore.', crowns: 2000, items: { steelBar: 40, hinges: 60, hardPlanks: 80, stone: 600 }, construction: 15, smithing: 28, discovery: 'crossing', gate: 'steel' }, // 600 stone in one go (2026-12-06; was 200): Storehouse 13, so a little leather (2026-12-09: the Ore yard now opens after the bridge)
  // Bluewater Isle: built from what the mainland has (no cobalt or teak, which are on the island).
  { id: 'ferry', name: 'The island ferry', desc: 'A boat and a jetty on the Saltreach, out to Bluewater Isle, where the rocks are streaked with blue.', crowns: 3000, items: { titaniumBar: 25, gears: 60, hardPlanks: 100, firebricks: 40, titaniumOre: 150, hardwood: 500 }, construction: 20, smithing: 38, discovery: 'island', gate: 'titanium', outpost: 4 }, // 500 hardwood logs in one go (2026-12-06): about timber Storehouse 11, less with the Log shed. Titanium bars 40 → 25 with 150 titanium ore instead (2026-12-06): less smelting, more raw ore that has to fit
  { id: 'bunkhouse', name: 'Bunkhouse', desc: 'Lodges additional hirelings. Opens hireling slot 3.', crowns: 3000, items: { hardPlanks: 40, hinges: 24, firebricks: 30, stone: 100 }, construction: 20 },
  // Cobalt age: the bunkhouse extension (teak planks and bearings) opens hireling slot 4.
  // Cobalt age: the way over the mountains to Mistmere, which opens the Mithril age.
  { id: 'highPass', name: 'Stabilise the high pass', desc: 'Shore up the old track over the mountains above Valley Head, the way to Mistmere and a blue-silver vein that shines by the lake.', crowns: 8000, items: { cobaltBar: 40, bearings: 60, hardPlanks: 120, firebricks: 60 }, construction: 30, smithing: 45, gate: 'cobalt', outpost: 5 },
  // Mithril age: the way up from Mistmere to the Ashen Steps.
  { id: 'ashRoad', name: 'The ash road', desc: 'Cut a cart road up the black ash terraces above Mistmere, toward the Ashen Steps and the dark green ore in their obsidian.', crowns: 15000, items: { mithrilBar: 60, springs: 90, yewPlanks: 120, firebricks: 80 }, construction: 45, smithing: 55, gate: 'mithril', outpost: 6 },
  // Adamantine age, mid-way: the bridge over the ash gorge to Hollowcrown (area 8), a step of the age's quest.
  { id: 'gorgeBridge', name: 'The gorge bridge', desc: 'A bridge of adamantine plates and yew over the ash gorge at the top of the Steps, the way on to Hollowcrown.', crowns: 18000, items: { adamantineBar: 30, plates: 60, yewPlanks: 160, firebricks: 100 }, construction: 55, smithing: 65, requires: 'ashRoad', trial: 'mithril', outpost: 7 },
  // Adamantine age's project: the old road through Hollowcrown, down to the ruins of Emberfall. Opens the Orichalcum age.
  { id: 'oldWay', name: 'Clear the old way', desc: 'Dig out the old paved road under the roots of Hollowcrown, down to the ruins of Emberfall by the sea, where the old smiths mined a brassy gold ore.', crowns: 30000, items: { adamantineBar: 30, plates: 80, ironwoodPlanks: 120, firebricks: 120 }, construction: 65, smithing: 70, gate: 'adamantine', outpost: 8 },
  // Orichalcum age: its project. The old smiths' great forge, lit again.
  { id: 'oldForge', name: 'Relight the old forge', desc: 'Clear the great forge hall at Emberfall and light its furnace for the first time in a thousand years.', crowns: 45000, items: { orichalcumBar: 8, sigils: 40, guardianCore: 20, ironwoodPlanks: 200, firebricks: 200 }, construction: 75, smithing: 80, gate: 'orichalcum', outpost: 9 },
  // The Last Seam's ending was a project here, the Masterwork, until 2026-12-15: it's the star now (star.ts).
  // Mithril age: the bunkhouse's yew wing opens hireling slot 5 (with the Adamantine age and Leadership 70).
  { id: 'bunkhouse3', name: 'Bunkhouse yew wing', desc: 'A long wing of yew bunks with a stove at each end. Opens hireling slot 5.', crowns: 12000, items: { yewPlanks: 60, springs: 30, firebricks: 60, exoticPlanks: 40 }, construction: 45, requires: 'bunkhouse2', trial: 'cobalt' },
  { id: 'bunkhouse2', name: 'Bunkhouse extension', desc: 'More bunks, built from teak. Opens hireling slot 4.', crowns: 6000, items: { exoticPlanks: 30, bearings: 30, firebricks: 40, hardPlanks: 60 }, construction: 25, requires: 'bunkhouse', trial: 'titanium' },
];
/** Area builds (design doc: Town, Area builds): small and additive, like every other bonus. */
export const AREA_BUILD_SPEED = 0.1;
export const AREA_BUILD_TRIP = 0.1;
const AREA_EFFECT = 'Gathering here is 10% faster, and trips here 10% shorter.';
/**
 * Area builds (2026-12-01): one smaller build in each area, about a quarter of that age's project. Each appears once
 * you've found the area's main resource. Cut stone comes in from Valley Head, once the Mason's yard is open.
 */
PROJECTS.push(...([
  { id: 'quarrySteps', area: 1, name: 'Quarry steps', desc: `Cut steps and a ramp down into the quarry in Kettle Hollow. ${AREA_EFFECT}`, crowns: 50, items: { planks: 30, nails: 30, stone: 40 }, construction: 3, discovery: 'stone' },
  { id: 'hillTrack', area: 2, name: 'The hill track', desc: `A gravel track up into Greyback Hills, with a bronze-shod gate. ${AREA_EFFECT}`, crowns: 150, items: { bronzeBar: 8, planks: 40, nails: 20, stone: 60 }, construction: 8, discovery: 'ironOre' },
  { id: 'coalChute', area: 3, name: 'The coal chute', desc: `A stone-lined chute down from the coal seam at Valley Head. ${AREA_EFFECT}`, crowns: 500, items: { ironBar: 12, nails: 40, cutStone: 30, planks: 40 }, construction: 15, discovery: 'coal' },
  { id: 'cliffHoist', area: 4, name: 'The cliff hoist', desc: `A hoist and a stone landing at the foot of the sea cliffs on the Saltreach. ${AREA_EFFECT}`, crowns: 800, items: { steelBar: 12, cord: 20, cutStone: 40, hardPlanks: 30 }, construction: 20, discovery: 'titaniumOre' },
  { id: 'slipway', area: 5, name: 'The teak slipway', desc: `A stone slipway on Bluewater Isle, for dragging logs and catches down to the boats. ${AREA_EFFECT}`, crowns: 1500, items: { titaniumBar: 12, exoticPlanks: 40, cutStone: 50, gears: 20 }, construction: 28, discovery: 'cobaltOre' },
  { id: 'lakeJetty', area: 6, name: 'The lake jetty', desc: `A jetty and a stone path round the shore of Mistmere. ${AREA_EFFECT}`, crowns: 3000, items: { cobaltBar: 12, yewPlanks: 40, cutStone: 60, bearings: 20 }, construction: 40, discovery: 'mithrilOre' },
  { id: 'ventCovers', area: 7, name: 'Vent covers', desc: `Stone covers over the worst steam vents on the Ashen Steps, and a path between them. ${AREA_EFFECT}`, crowns: 5000, items: { mithrilBar: 12, firebricks: 40, cutStone: 80, springs: 20 }, construction: 50, discovery: 'adamantineOre' },
  { id: 'ropeWalks', area: 8, name: 'Rope walks', desc: `Rope bridges between the big trunks of Hollowcrown, above the roots. ${AREA_EFFECT}`, crowns: 7000, items: { adamantineBar: 8, ironwoodPlanks: 40, cord: 60, plates: 20 }, construction: 60, discovery: 'ironwood' },
  { id: 'harbourCrane', area: 9, name: 'The harbour crane', desc: `A crane on the old stone quay at Emberfall, rebuilt to lift scrap and catches. ${AREA_EFFECT}`, crowns: 10000, items: { adamantineBar: 10, cutStone: 120, plates: 30, ironwoodPlanks: 40 }, construction: 70, discovery: 'orichalcumOre' },
  { id: 'shaftProps', area: 10, name: 'Shaft props', desc: `Ironwood props and stone footings down the Last Seam's shaft. ${AREA_EFFECT}`, crowns: 20000, items: { orichalcumBar: 2, ironwoodPlanks: 80, cutStone: 150, sigils: 10 }, construction: 80, discovery: 'seamOre' },
] as ProjectDef[]));
/**
 * The halls of Emberfall (docs/PLAN_LATE_GOALS.md, 2026-12-19): six ruined halls round the old forge, found one at a time
 * by exploring and restored in any order. Optional. Each asks for a skill the long wait for orichalcum leaves alone,
 * holds a couple of orichalcum bars (HALL_BARS), and gives a small bonus until you retire.
 */
export const HALL_BARS = 2;
export const HALL = { crew: 0.05, crops: 0.05, cores: 2, scrap: 0.1, spells: 1 } as const;
PROJECTS.push(...([
  { id: 'hallCook', name: 'The cook hall', desc: 'Long ovens and a table for sixty. A tally of meals is scratched beside the door, and it stops halfway through a day.', crowns: 8000, items: { crayfishBoil: 20, crayfishTart: 20 }, construction: 65, discovery: 'hall:cook',
    hall: { skill: ['cooking', 60], gives: 'Hirelings gathering at Emberfall work 5% faster.' } },
  { id: 'hallHerb', name: 'The herb court', desc: 'Stone beds under a fallen roof, each with the name of a herb cut into it. Most were for burns, and a few were for ringing in the ears.', crowns: 8000, items: { starfennel: 60, cutStone: 40 }, construction: 65, discovery: 'hall:herb',
    hall: { skill: ['farming', 65], gives: 'Crops grow 5% faster.' } },
  { id: 'hallNet', name: 'The net loft', desc: 'A long room over the harbour, where nets were mended. One rope still hangs from the beam, thicker than any boat needs.', crowns: 8000, items: { rope: 40, leather: 30 }, construction: 65, discovery: 'hall:net',
    hall: { skill: ['crafting', 50], gives: 'Sharks bite in the evening as well as the morning.' } },
  { id: 'hallRune', name: 'The rune room', desc: 'The walls are covered in small marks, the same eight over and over. Someone was working out how long a note lasts.', crowns: 8000, items: { cutRuby: 6, cutEmerald: 10 }, construction: 65, discovery: 'hall:rune',
    hall: { skill: ['magic', 40], gives: 'You can keep one more spell on at a time.' } },
  { id: 'hallGuard', name: 'The guard room', desc: 'The guardians stood here when they were not on watch. Their orders are cut over the arch: let no one carry it out until it is finished.', crowns: 8000, items: { ironwoodPlanks: 40, plates: 20 }, construction: 65, discovery: 'hall:guard',
    hall: { kills: 40, gives: 'Ruin guardians drop their cores twice as often.' } },
  { id: 'hallSlag', name: 'The slag yard', desc: 'Heaps of slag behind the great furnace. One pit is dug in the shape of a cup, taller than a house.', crowns: 8000, items: { firebricks: 150, plates: 60 }, construction: 80, discovery: 'hall:slag',
    hall: { gives: 'A bar smelted from orichalcum scrap takes 10% less scrap.' } },
] as ProjectDef[]));
export const HALLS: ProjectDef[] = PROJECTS.filter((p) => p.hall);

/** The area build for an area, if any. */
export const areaBuild = (area: number): ProjectDef | undefined => PROJECTS.find((p) => p.area === area);
/** The age project that opens the age after `metal` (its "trial"), for lock text: "Needs the blast furnace". */
export const ageProjectName = (metal: string): string => { const p = PROJECTS.find((x) => x.gate === metal); return p ? projectRef(p) : `the ${metal} age project`; };
/** A project's name inside a sentence: "the smithy", "the river bridge", "the high pass stabilised". */
export const projectRef = (p: ProjectDef): string => (p.id === 'highPass' ? 'the high pass stabilised' : p.id === 'oldWay' ? 'the old way cleared' : p.id === 'oldForge' ? 'the old forge relit' : `the ${['ashRoad'].includes(p.id) ? p.name.slice(4) : lcFirstName(p.name.replace(/^The /, ''))}`);
/** A project as a thing to make for (2026-12-14): "the high pass", not "the high pass stabilised". */
export const projectThing = (p: ProjectDef): string => projectRef(p).replace(/ (stabilised|cleared|relit)$/, '');
const lcFirstName = (n: string): string => n[0].toLowerCase() + n.slice(1);
/** Displaying a set in the trophy hall costs this many crowns, plus one of each piece. */
export const TROPHY_CROWNS = 1000;

/** Inn: commission slots at levels 1, 3, 6 and 10, and 20 minutes of time away a level (was 6), up to level 20. */
/** Inn levels that add a commission slot (2026-12-01; was every level to 6, which gave 7 slots by the Steel age). */
export const INN_SLOT_LEVELS = [1, 3, 6, 10];
export const innSlots = (inn: number): number => INN_SLOT_LEVELS.filter((l) => inn >= l).length;
/**
 * Training yard levels (2026-12-03), upgraded in Town once the yard is built: each makes fight drops 4% more likely
 * and resting between fights 5% faster, up to level 10 (+40%, +50%). Level L needs Construction 20 + 4L. Paid in leather
 * for the practice dummies, planks that move up a grade, and a metal part of the age for the weapon racks.
 */
export const YARD_MAX_LEVEL = 10;
export const YARD_DROP_STEP = 0.04;
export const YARD_REST_STEP = 0.05;
const YARD_LEATHER: Rung[] = [[1, 'leather', 6]];
const YARD_TIMBER: Rung[] = [[1, 'hardPlanks', 15], [4, 'exoticPlanks', 12], [8, 'yewPlanks', 12]];
const YARD_PART: Rung[] = [[1, 'hinges', 6], [3, 'gears', 6], [5, 'bearings', 6], [8, 'springs', 6]];
export function yardCost(n: number): { items: Cost; construction: number } {
  return { items: gradeCost(n + 1, [YARD_LEATHER, YARD_TIMBER, YARD_PART]), construction: 20 + 4 * (n + 1) };
}
/** The Inn's top level (2026-12-02). */
export const INN_MAX_LEVEL = 20;
/** Time away each Inn level adds (2026-12-02; was 6 minutes): about 8 hours, a night, by the Mithril age. */
export const INN_OFFLINE_S = 20 * 60;
// The Inn's materials follow the ages its Construction gate (4 a level) lines up with: nails from level 2 (slot 2 needs
// level 3 in the Iron age), hinges from 4, gears from 7 (Titanium), bearings 10, springs 12, plates 15, sigils 17.
const INN_MASONRY: Rung[] = [[1, 'stone', 25], [7, 'cutStone', 8], [13, 'firebricks', 8]];
const INN_TIMBER: Rung[] = [[1, 'planks', 25], [4, 'hardPlanks', 15], [10, 'exoticPlanks', 15], [13, 'yewPlanks', 15], [17, 'ironwoodPlanks', 15]];
const INN_PART: Rung[] = [[2, 'nails', 8], [4, 'hinges', 6], [7, 'gears', 6], [10, 'bearings', 6], [12, 'springs', 6], [15, 'plates', 6], [17, 'sigils', 4]];
export function innCost(n: number): { items: Cost; crowns: number; construction: number } {
  // Crowns grow 30% a level (about 2,000 at level 10, 17,000 at 19), so later levels are a real spend.
  return { items: gradeCost(n + 1, [INN_MASONRY, INN_TIMBER, INN_PART]), crowns: n === 0 ? 0 : Math.round(150 * 1.3 ** n), construction: 1 + 4 * n };
}

/** Camps: one Workbench per skill, +1.5% action speed per level, level capped at your Construction level. */
export const WORKBENCH_SKILLS = ['mining', 'woodcutting', 'smithing', 'construction', 'farming', 'fishing', 'cooking', 'crafting', 'herblore', 'magic'] as const;
export type WorkbenchSkill = (typeof WORKBENCH_SKILLS)[number];
/** Each skill's workbench has a name of its own (the Camp tab). */
export const WORKBENCH_NAMES: Record<WorkbenchSkill, string> = {
  mining: 'Mining camp', woodcutting: 'Logging camp', smithing: 'Smithy', construction: "Carpenter's shed", farming: 'Tool shed',
  fishing: 'Fishing hut', cooking: 'Larder', crafting: "Jeweller's bench", herblore: 'Drying racks', magic: 'Ritual circle',
};
/**
 * Building levels (2026-12-02; they replaced the per-skill workbenches): each level makes the work done at that
 * building 1.5% faster (formulas.ts workbenchSpeed), up to your Construction level. The Firepit and the Kitchen share
 * one cooking level. Mining and woodcutting happen out in the field, so their speed comes from tool +levels instead.
 */
export const BUILDING_WORK: Partial<Record<BuildingId, string>> = {
  furnace: 'Smelting', anvil: 'Forging', sawpit: 'Sawing', masons: 'Cutting stone', firepit: 'Cooking', kitchen: 'Cooking',
  bench: 'Crafting', still: 'Brewing', plot: 'Planting and harvesting', dock: 'Fishing', sanctum: 'Enchanting',
};
/**
 * What a building's levels and fittings give, as a line: "Smelting 3% faster". The Farm's give more crops per pick
 * instead (2026-12-10): the hoe is the farm's speed, and more crops per pick means less harvesting, not more.
 */
export const workLine = (id: BuildingId, pct: string): string => (id === 'plot' ? `${pct} more crops per pick` : `${BUILDING_WORK[id]} ${pct} faster`);
/** Where a building's level is kept: the Firepit's is the Kitchen's. */
export const levelKey = (id: BuildingId): BuildingId => (id === 'firepit' ? 'kitchen' : id);
/**
 * A building level's cost (2026-12-02): one masonry item, one timber and one metal part. At set levels each one swaps
 * up a grade (stone to cut stone to firebricks, softwood to hardwood, teak, yew and ironwood planks, rivets to the next
 * metal's part) and its count drops back down; between swaps it grows 10% a level. Levels stop at 40. So the materials follow the ages,
 * and no level is a wall of cheap planks. `n` is the current level; this is the cost of level n + 1.
 */
/** The most a building's level goes (2026-12-02): +60% for its own work at 1.5% a level. */
export const BUILDING_MAX_LEVEL = 40;
/**
 * A material ladder (2026-12-02): for level L, each ladder's current grade (the last rung at or below L), its count
 * growing 10% a level since that grade started, times `mult`. Building levels, Storehouse levels and the Inn use it.
 */
export type Rung = [from: number, item: ItemId, base: number];
/**
 * The house price ratio (2026-12-06): an upgrade you can buy again and again costs this much more each time, as most
 * Kittens Game buildings do. Tracks that differ do so on purpose (design doc: Upgrade costs).
 */
export const PRICE_RATIO = 1.15;
// Grades change at fixed levels on purpose (2026-12-03): a level that asks for teak planks waits until you can make
// them, so levels follow your progress.
export function gradeCost(L: number, ladders: Rung[][], mult = 1): Cost {
  const c: Cost = {};
  for (const ladder of ladders) {
    const step = [...ladder].reverse().find(([from]) => L >= from);
    if (step) c[step[1]] = Math.ceil(step[2] * 1.1 ** (L - step[0]) * mult);
  }
  return c;
}
/**
 * Building levels (2026-12-06, docs/PLAN_BUILDINGS.md): each building has its own recipe, the same things at every
 * level: one raw item of its own age (which has a Storehouse limit) and one or two made goods of its age, each growing
 * PRICE_RATIO (1.15) a level. No grade swaps and no age bands: the Storehouse decides the biggest level you can pay
 * for, as in Kittens Game. Level 30 needs about Storehouse 20; level 40 about 37. The Firepit shares the Kitchen's.
 */
export const LEVEL_RECIPES: Record<BuildingId, Cost> = {
  furnace: { stone: 20, clay: 15, bronzeBar: 4 },
  sawpit: { softwood: 25, rivets: 4 },
  anvil: { stone: 20, bronzeBar: 5 },
  masons: { stone: 30, planks: 10 },
  plot: { potato: 30, nails: 6, planks: 10 },
  dock: { softwood: 25, cord: 10, nails: 6 },
  bench: { hardwood: 20, ironBar: 2 },
  still: { flax: 25, pipes: 3 },
  kitchen: { clay: 20, bricks: 10, hinges: 2 },
  firepit: { clay: 20, bricks: 10, hinges: 2 },
  sanctum: { titaniumOre: 20, cutStone: 4, gears: 1 },
};
export function buildingLevelCost(id: BuildingId, n: number): Cost {
  return Object.fromEntries(Object.entries(LEVEL_RECIPES[levelKey(id)]).map(([k, v]) => [k, Math.ceil((v as number) * PRICE_RATIO ** n)]));
}
export function workbenchCost(n: number): Cost {
  const g = (b: number) => Math.ceil(b * 1.15 ** n);
  const c: Cost = { planks: g(10), stone: g(10) };
  if (n >= 3) c.rivets = g(3);
  if (n >= 10) c.nails = g(2);
  if (n >= 15) c.hardPlanks = g(4);
  if (n >= 20) c.gears = g(2);
  return c;
}

/** Packs. Review #2: Pockets 10 to start, a riveted Sack as the pre-Satchel step; Crafting makes the rest at the Bench. */
export interface PackDef { id: string; name: string; carry: number; cost?: Cost; smithing?: number; crafting?: number; construction?: number; needs?: BuildingId }
export const PACKS: PackDef[] = [
  { id: 'pockets', name: 'Pockets', carry: 10 },
  { id: 'sack', name: 'Riveted sack', carry: 15, cost: { rivets: 10, softwood: 10 }, smithing: 5, needs: 'anvil' },
  { id: 'satchel', name: 'Satchel', carry: 20, cost: { cord: 12 }, crafting: 1, needs: 'bench' },
  { id: 'backpack', name: 'Backpack', carry: 40, cost: { cord: 24, rivets: 20 }, crafting: 10, needs: 'bench' },
  { id: 'packFrame', name: 'Pack Frame', carry: 80, cost: { cord: 30, hardPlanks: 8, hinges: 12 }, crafting: 20, needs: 'bench' },
];

/**
 * Vehicles are built with Construction and need Smithing parts. They add a little carry and mostly cut travel time,
 * because shorter trips are what keeps far areas efficient. Each one you build goes to you first, then to your
 * hirelings in order.
 */
export const HANDCART = { name: 'Handcart', carry: 100, tripMult: 0.85, construction: 30, cost: { gears: 8, nails: 20, hardPlanks: 24 } as Cost };
/**
 * The Ox cart (Vehicles, built 2026-11-29): Construction 40, the doc's 6 bearings, 12 hinges and 20 teak planks, and 10 leather for the yoke (2026-12-16). It carries
 * 250 (the doc's draft 500 is cut like the Handcart's 150 was) and cuts trips by 25%. Like the Handcart it goes to you first,
 * then hirelings in order; whoever has one uses it instead of a Handcart.
 */
export const OXCART = { name: 'Ox cart', carry: 250, tripMult: 0.75, construction: 40, cost: { bearings: 6, hinges: 12, exoticPlanks: 20, leather: 10 } as Cost };

/**
 * Agility (1 to 99) levels from trips you walk: 5 actions' XP at the area's tier per trip. Each leg of a trip has a
 * chance of Agility × 0.5% (49.5% at 99) to find a shortcut that halves it, which averages the doc's −24.5% at 99.
 */
export const AGILITY_ACTIONS_PER_TRIP = 5;
export const SHORTCUT_PER_LEVEL = 0.5 / 99; // a 50% chance at level 99 exactly (changed 2026-11-30 from 0.5%, 49.5%)

/**
 * Magic: an Enchant action spends 20 raw items of one tier from one raw pool and adds enchantment E = 1.2^(tier−1) to
 * one target. The tier you can spend is one per 10 Magic levels. bonus = cap × enchantReach(Magic) × enchantShare(E)
 * (formulas.ts; slower since 2026-12-15).
 */
export const ENCHANT_ITEMS = 20;
/** Overflow altar (review #46): raw items the Storehouse can't hold feed the altar at half the rate of enchanting by hand, with a quarter of its XP (ALTAR_XP). */
export const ALTAR_ITEMS = 2 * ENCHANT_ITEMS;
/** Altar upgrades: each adds 5% of the hand rate (50% → 75% at level 5). Level n needs Magic 10n. */
export const ALTAR_MAX = 5;
export const altarEfficiency = (lv: number): number => 0.5 + 0.05 * lv;
/** Cost of going from level n to n + 1: cut sapphires and titanium bars. */
export const altarCost = (n: number): Partial<Record<ItemId, number>> => ({ cutSapphire: n + 1, titaniumBar: 10 * (n + 1) });
export type EnchantTarget = 'ring:hauler' | 'ring:wayfarer' | 'ring:prospector' | 'ring:warrior' | 'ring:scholar' | 'tool:pickaxe' | 'tool:axe' | 'tool:hoe' | 'tackle' | 'pack' | 'weapon' | 'armour';
/** What can be enchanted, and the most it can give at Magic 99. The hoe and tackle joined on 2026-12-15, when combat gear split in two. */
export const ENCHANT_TARGETS: { id: EnchantTarget; name: string; cap: number; effect: string }[] = [
  { id: 'tool:pickaxe', name: 'Pickaxe', cap: 0.25, effect: 'mining speed' },
  { id: 'tool:axe', name: 'Axe', cap: 0.25, effect: 'woodcutting speed' },
  { id: 'tool:hoe', name: 'Hoe', cap: 0.25, effect: 'planting and harvesting speed' },
  { id: 'tackle', name: 'Tackle', cap: 0.25, effect: 'fishing speed' },
  { id: 'pack', name: 'Pack', cap: 0.25, effect: 'carry' },
  { id: 'weapon', name: 'Weapon', cap: 0.25, effect: 'weapon power' },
  { id: 'armour', name: 'Armour', cap: 0.25, effect: 'armour power' },
  { id: 'ring:hauler', name: "Hauler's Ring", cap: 0.5, effect: "of the ring's base effect" },
  { id: 'ring:wayfarer', name: "Wayfarer's Ring", cap: 0.5, effect: "of the ring's base effect" },
  { id: 'ring:prospector', name: "Prospector's Ring", cap: 0.5, effect: "of the ring's base effect" },
  { id: 'ring:warrior', name: "Warrior's Ring", cap: 0.5, effect: "of the ring's base effect" },
  { id: 'ring:scholar', name: "Scholar's Ring", cap: 0.5, effect: "of the ring's base effect" },
];

/** Jewelry: one ring per stone; wear one at a time and swap freely. +n upgrades (to +20) add 5% of the base each. */
export type RingId = 'hauler' | 'wayfarer' | 'prospector' | 'warrior' | 'scholar';
export interface RingDef { id: RingId; name: string; crafting: number; cost: Cost; bar: ItemId; base: number; effect: string }
export const RINGS: RingDef[] = [
  { id: 'hauler', name: "Hauler's Ring", crafting: 14, cost: { silverBar: 2 }, bar: 'silverBar', base: 0.02, effect: 'carry' },
  { id: 'wayfarer', name: "Wayfarer's Ring", crafting: 32, cost: { silverBar: 2, cutSapphire: 1 }, bar: 'silverBar', base: 0.02, effect: 'trip time' },
  // One gem per ring (2026-12-03): the Prospector's Ring takes an emerald now, and the Scholar's Ring is built.
  { id: 'prospector', name: "Prospector's Ring", crafting: 38, cost: { goldBar: 3, cutEmerald: 1 }, bar: 'goldBar', base: 0.02, effect: 'gather yield' },
  { id: 'warrior', name: "Warrior's Ring", crafting: 52, cost: { goldBar: 3, cutRuby: 1 }, bar: 'goldBar', base: 0.04, effect: 'melee damage' },
  { id: 'scholar', name: "Scholar's Ring", crafting: 72, cost: { goldBar: 4, cutDiamond: 1 }, bar: 'goldBar', base: 0.01, effect: 'XP in every skill' },
];
export const RING_MAX_PLUS = 20;
/** Ring +levels (2026-12-03; were 5% of base at 2 × 1.2^n bars): each adds 15% of the ring's base, at 4 × 1.25^n bars. */
export const RING_PLUS_STEP = 0.15;
export const ringUpgradeCost = (n: number): number => Math.ceil(4 * 1.25 ** n);
/**
 * A ring's +level cost in full (2026-12-03; no crowns): its metal, a gem and a material that fits what the ring does.
 * Cut gems (so the gem levels wait for Crafting 30): one at every even level to +10, then one every level (15 to +20).
 * Hauler's (carry): leather. Wayfarer's (trips): cord, then rope from +11. Prospector's (yield): coal. Warrior's
 * (damage): wolf fangs, then goblin ears from +11. Scholar's (XP): cut stone. Each ring's own gem: sapphires for the
 * two silver rings, emeralds for the Prospector's, rubies for the Warrior's, diamonds for the Scholar's. `n` is the
 * current level, so this is the cost of +n+1.
 */
export const RING_GEM: Record<RingId, ItemId> = { hauler: 'cutSapphire', wayfarer: 'cutSapphire', prospector: 'cutEmerald', warrior: 'cutRuby', scholar: 'cutDiamond' };
const RING_MATERIAL: Record<RingId, [ItemId, ItemId, number]> = {
  hauler: ['leather', 'leather', 2], wayfarer: ['cord', 'rope', 3], prospector: ['coal', 'coal', 10], warrior: ['wolfFang', 'goblinEar', 2],
  scholar: ['cutStone', 'cutStone', 4], // a study's walls
};
export function ringPlusCost(r: RingDef, n: number): Cost {
  const L = n + 1;
  const [early, late, base] = RING_MATERIAL[r.id];
  const c: Cost = { [r.bar]: ringUpgradeCost(n), [L > 10 ? late : early]: Math.ceil(base * 1.2 ** n) };
  if (L > 10 || L % 2 === 0) c[RING_GEM[r.id]] = 1;
  return c;
}

/** Workshop (reworked 2026-12-06): three tracks of 20 levels, +1% each (+20% at the top), each paid in its own materials. */
export type WorkshopTrack = 'racks' | 'harness' | 'mentors';
export const WORKSHOP_TRACKS: { id: WorkshopTrack; name: string; effect: string }[] = [
  { id: 'racks', name: 'Tool Racks', effect: 'hireling speed' },
  { id: 'harness', name: 'Harnesses', effect: 'hireling carry' },
  { id: 'mentors', name: 'Mentors', effect: 'hireling rate (points)' },
];
/** 40 since 2026-12-06 (was 20): each level now takes a raw item too, so the Storehouse limits it like everything else. */
export const WORKSHOP_MAX = 40;
/**
 * A share of `total` spread over a ladder of materials: the newest tier opens every `step` levels, and older tiers
 * still take a share, weighted 0.75^(T−t), so the early materials stay in use.
 */
function ladder(total: number, n: number, items: ItemId[], step: number): Cost {
  const T = Math.min(items.length, 1 + Math.floor(n / step));
  const weights = items.slice(0, T).map((_, i) => 0.75 ** (T - 1 - i));
  const sum = weights.reduce((a, b) => a + b, 0);
  const c: Cost = {};
  weights.forEach((w, i) => { c[items[i]] = Math.ceil(total * (w / sum)); });
  return c;
}
/**
 * workshopCost(track, n) = 120 × 1.15^n item-equivalents (2026-12-06; was 120 × 1.2^n over 40 levels of +0.5%, which
 * put the top levels thousands of hours away), each track in its own materials:
 * - Tool Racks: half planks (softwood, then hardwood from level 10), half parts (rivets, nails, hinges, gears; a new
 *   one every 4 levels).
 * - Harnesses: flax cord, then hemp rope from level 10, and a little leather (2026-12-16: 3, growing 6% a level, for 15% of the cord and rope).
 * - Mentors: nine tenths bricks (firebricks from level 10), one tenth jewelry (silver, then gold from level 10), to pay them.
 */
export function workshopCost(track: WorkshopTrack, n: number): Cost {
  const total = 120 * PRICE_RATIO ** n;
  // A raw item for each track (2026-12-06), growing at the same 1.15: hardwood logs for the racks, flax for the
  // harnesses, clay for the mentors' bricks. It has to fit in the Storehouse.
  const raw = Math.ceil(20 * PRICE_RATIO ** n);
  if (track === 'racks') return { ...ladder(total / 2, n, ['planks', 'hardPlanks'], 10), ...ladder(total / 2, n, ['rivets', 'nails', 'hinges', 'gears'], 4), hardwood: raw };
  if (track === 'harness') return { ...ladder(total * 0.85, n, ['cord', 'rope'], 10), leather: Math.ceil(3 * 1.06 ** n), flax: raw };
  return { ...ladder(total * 0.9, n, ['bricks', 'firebricks'], 10), ...ladder(total * 0.1, n, ['silverJewelry', 'goldJewelry'], 10), clay: raw };
}

/** Herblore buffs: switched on, one uses its own potions, strongest first, then plain doses at strength I. With neither it switches off. */
export type BuffId = 'learning' | 'harvest' | 'haste' | 'burden' | 'fury';
/**
 * Buff tiers I to IV, one per herb's Herblore level: effect, and doses used per hour (changed 2026-11-30 from five
 * tiers draining 1 to 6.6 doses a minute, which cost 33 to 94 minutes of your work an hour for +1% to +5%).
 * Now a buff costs about a quarter to a half of what it gives: tier I is about half a minute of work an hour.
 */
// `herblore` here is the old shared level for each tier, kept for the cost check in tests; each buff now has its own
// tier levels (BUFFS[].tiers, 2026-12-02).
export const BUFF_TIERS = [
  { herblore: 1, effect: 0.02, perHour: 1 },
  { herblore: 30, effect: 0.03, perHour: 2 },
  { herblore: 50, effect: 0.04, perHour: 3 },
  { herblore: 70, effect: 0.05, perHour: 4 },
];
/** A saved tier from before 2026-11-30 (up to V) counts as the top tier now. */
export const buffTier = (t: number) => BUFF_TIERS[Math.min(t, BUFF_TIERS.length - 1)];

/** The Storehouse's four stores. */
export const STORE_NAMES: Record<PoolId, string> = { ore: 'Ore crates', timber: 'Lumber racks', fish: 'Fish barrels', farm: 'Crop bins' };
/**
 * A Storehouse level's cost (one pattern for every store since 2026-12-16): the raw item it holds, planks, and a little
 * of one thing that suits it. Until then the lumber racks took stone and no planks, the ore crates took leather, and
 * each store's own item started at a different level. ×1.15 a level (PRICE_RATIO). No grade swaps, so no level waits
 * for a later age's goods (better wood is a choice: STORE_PLANKS); the raw part has to fit in the store, a wall near
 * level 43. The space each level adds (9%) is unchanged. The Storehouse books (journal.ts, 2026-12-16) bring ×1.15 down
 * to ×1.135, half a point each: a third off at level 30, and the wall moves to about level 57.
 */
export const STORE_RECIPES: Record<PoolId, { raw: ItemId; own: ItemId }> = {
  ore: { raw: 'stone', own: 'rivets' }, // riveted crates
  timber: { raw: 'softwood', own: 'cord' }, // cord lashes the racks
  fish: { raw: 'shrimp', own: 'charcoal' }, // pitch, burned from charcoal, seals the barrels
  farm: { raw: 'potato', own: 'bricks' }, // a brick floor keeps the crops dry
};
/** The same amounts for every store: raw and planks grow by the price ratio a level, its own item by 6% from STORE_OWN_FROM. */
export const STORE_RAW = 20, STORE_PLANK = 7, STORE_OWN = 3, STORE_OWN_FROM = 5, STORE_OWN_GROWTH = 1.06;
/**
 * Planks a Storehouse level can be paid in, your choice (2026-12-16), and how many softwood planks each is worth. Twice
 * as much a grade, close to the work in them (2, 4, 7.5 and 19 times), and the logs take less room. Softwood always works.
 * Then the same wood's logs, for the lumber racks, and what each is worth (the work: 1.4, 1.9, 3 and 4.5 times).
 */
export const STORE_PLANKS = [
  ['planks', 1, 'softwood', 1], ['hardPlanks', 2, 'hardwood', 1.5], ['exoticPlanks', 4, 'exotic', 2], ['yewPlanks', 8, 'yew', 3], ['ironwoodPlanks', 16, 'ironwood', 4.5],
] as const;
export type StorePlank = (typeof STORE_PLANKS)[number][0];
export function storehouseCost(pool: PoolId, n: number, ratio = PRICE_RATIO): Cost {
  const { raw, own } = STORE_RECIPES[pool];
  const c: Cost = { [raw]: Math.ceil(STORE_RAW * ratio ** n), planks: Math.ceil(STORE_PLANK * ratio ** n) };
  if (n + 1 >= STORE_OWN_FROM) c[own] = Math.ceil(STORE_OWN * STORE_OWN_GROWTH ** (n + 1 - STORE_OWN_FROM));
  return c;
}

/**
 * Combat (design doc: Combat): one enemy per area at the area's unlock level + 5, tuned in sim/sim8_combat.py to
 * about 18 s a kill (8% longer per area) and a max hit of 15% of a same-level player's HP. `accuracy` is their accuracy
 * rating; `defence` is a level. 2026-12-14: accuracy rises by area (5, then 2 + 2 x area); it was 5 for all of them, so
 * a goblin hit you no more often than a rat. Food eaten is now 26% of an hour of cooking in area 1, up to 97% in area 10.
 */
export interface EnemyDef { area: number; name: string; level: number; hp: number; maxHit: number; accuracy: number; defence: number; project?: ProjectId; /** Signature drop: 1 kill in 8, pity at 16. */ drop: ItemId; /** The area's boss: a big one with a name, or (from the Ashen Steps) a different creature. */ boss: string; /** How the boss turns up, when it isn't a bigger one of the same kind. */ bossArrives?: string }
export const ENEMIES: EnemyDef[] = [
  { area: 1, name: 'Quarry rat', level: 6, hp: 8, maxHit: 2, accuracy: 5, defence: 6, drop: 'bones', boss: 'Old Gnawtooth' },
  { area: 2, name: 'Hill boar', level: 15, hp: 15, maxHit: 3, accuracy: 6, defence: 15, drop: 'boarHide', boss: 'Ironbristle' },
  { area: 3, name: 'Pit wolf', level: 25, hp: 26, maxHit: 5, accuracy: 8, defence: 25, drop: 'wolfFang', boss: 'Greymaw' },
  { area: 4, name: 'Dune goblin', level: 35, hp: 45, maxHit: 6, accuracy: 10, defence: 35, project: 'bridge', drop: 'goblinEar', boss: 'Chief Skabble' },
  { area: 5, name: 'Reef lurker', level: 45, hp: 70, maxHit: 7, accuracy: 12, defence: 45, project: 'ferry', drop: 'lurkerScale', boss: 'The Pale Lurker' },
  // Mistmere (plan: the Combat table's area 6). Pelts line an outpost's tents.
  { area: 6, name: 'Fell bear', level: 55, hp: 104, maxHit: 9, accuracy: 14, defence: 55, project: 'highPass', drop: 'bearPelt', boss: 'Old Greyfoot' },
  // The Ashen Steps (the Combat table's area 7). The boss is a different creature: a serpent that sleeps under the terraces.
  // Hollowcrown (the Combat table's area 8). Troll fat keeps a dish from burning.
  { area: 8, name: 'Moss troll', level: 75, hp: 187, maxHit: 11, accuracy: 18, defence: 75, project: 'gorgeBridge', drop: 'trollFat', boss: 'Old Mossback' },
  // Emberfall (area 9): the old smiths' guardians, still on watch in their halls. The old forge needs their cores.
  { area: 9, name: 'Ruin guardian', level: 85, hp: 321, maxHit: 13, accuracy: 20, defence: 85, project: 'oldWay', drop: 'guardianCore', boss: 'The Last Warden', bossArrives: 'Something huge unfolds from the rubble. The Last Warden is still on watch.' },
  // The Last Seam (area 10): blind things in the deep shaft, and the Heart of the Mountain at the bottom.
  { area: 10, name: 'Seam crawler', level: 95, hp: 550, maxHit: 15, accuracy: 22, defence: 95, project: 'oldForge', drop: 'heartstone', boss: 'The Heart of the Mountain', bossArrives: 'The rock at the bottom of the shaft starts to move. The Heart of the Mountain has woken.' },
  { area: 7, name: 'Magma elemental', level: 65, hp: 156, maxHit: 10, accuracy: 16, defence: 65, project: 'ashRoad', drop: 'magmaCrystal', boss: 'The Ash Wyrm', bossArrives: 'The ground shifts. The Ash Wyrm comes up out of the ash.' },
];
/**
 * Armour for the area (design doc: Combat, 2026-12-14): each area expects armour of its own metal (goblins expect
 * titanium). For each metal your set falls short, its monsters' accuracy goes up by this much of itself: 2 = three times
 * the accuracy one metal behind, five times two behind.
 */
export const ARMOUR_SHORT_STEP = 2;
export const SIGNATURE_DROP = { chance: 1 / 8, pity: 16 };
/**
 * Bosses (Combat: bosses): each trip out has a 4% chance that the area's boss turns up first. A boss has 5x the HP,
 * 1.5x the max hit and accuracy, and +10 defence. Beating one gives 3 of the area's signature drop, 10x the area in
 * crowns, and a sapphire from area 3.
 * 2026-12-06: the 4% is for every 10 places in your pack (a trip ends when the pack is full of spoils, so a bigger pack
 * means longer trips and the chance per hour stays the same). Pity: after 300 kills in an area without its boss (30
 * trips with Pockets), it's waiting on the next trip. A boss you leave unbeaten is back within 100 kills (10 Pockets
 * trips), so you can train on the ordinary ones in between.
 */
export const BOSS = { chance: 0.04, perPack: 10, pityKills: 300, backAfter: 100, hp: 5, hit: 1.5, accuracy: 1.5, defence: 10, drops: 3, crowns: 10 };
/**
 * Bosses and the crew (design doc: Combat, Bosses; 2026-12-07): outside the valley (the Saltreach on), hirelings won't
 * gather in an area until you've beaten its boss. You can still gather there yourself. A soft gate: the fight can wait,
 * at a cost. Not from Valley Head: its pits are behind the Training Yard, which takes titanium bars, so the crew would
 * have had no coal for the whole Steel age.
 */
export const CREW_BOSS_FROM = 4;
/**
 * Hunting grounds (design doc: Combat, Hunting grounds; 2026-12-07): an optional quest for each area with monsters.
 * Win 200 fights there and beat its boss, and trips there are 5% shorter for the rest of the run.
 */
export const HUNT = { kills: 200, trip: 0.05 };
/** Leather straps (Crafting): +2% carry each, up to 5. Strap n + 1 costs 5(n + 1) leather and needs Crafting 15 + 5n. */
/**
 * Leather straps on your pack: +2% carry each. Up to 10 (2026-12-03; was 5): straps 6 to 10 need Crafting 40 to 60,
 * take rope instead of cord, and from the 8th a few fell bear pelts (3, 4, 5). All ten: 275 leather, +20% carry.
 */
export const STRAPS_MAX = 10;
export const STRAP_CARRY = 0.02;
export function strapCost(n: number): Cost {
  const c: Cost = { leather: 5 * (n + 1) };
  if (n < 5) c.cord = 4; else c.rope = 4;
  if (n >= 7) c.bearPelt = n - 4;
  return c;
}
export const strapLevel = (n: number): number => 15 + 5 * n;
/** Magma crystals: with the toggle on, starting a smelt sets one in the fire, and the next 16 smelting actions are 1.5x as fast. */
export const MAGMA = { smelts: 16, speed: 1.5 };
/** Troll fat: with the toggle on, a cook that starts with none in the pan uses one, and the next 10 cooks can't burn. */
export const TROLL_FAT = { cooks: 10 };
/** Bonemeal: a bed planted with it yields one more. Fury drains a goblin ear every 5 minutes. */
export const BONEMEAL_EXTRA = 1;

/** Lurker scales (area 5): set one into an enchant to make it 50% stronger. */
export const SCALE_ENCHANT_MULT = 1.5;
/** A moonpearl set into an enchant makes it count as five (2026-12-15): at most one pearl every few hours of night fishing. */
export const PEARL_ENCHANT_MULT = 5;

/**
 * Rites (2026-12-14): the crown sink in Magic. At the Sanctum you hold one rite at a time, paid for in crowns each
 * morning after the wages: 6%, up to 10% at Magic 99. The price rises 15% with each age. Rebalanced on 2026-12-19 from
 * 40 crowns (30% more an age) for 3% to 5%, when the best one cost about four times what it brought in. `times`: the two that bring
 * in least for their size give more of it.
 */
export type RiteId = 'road' | 'plenty' | 'maker' | 'lore' | 'crew';
export const RITES: { id: RiteId; name: string; effect: string; magic: number; times?: number }[] = [
  { id: 'road', name: 'Rite of the Road', effect: 'trip speed, for you and your hirelings', magic: 1, times: 2 },
  { id: 'plenty', name: 'Rite of Plenty', effect: 'gathering yield', magic: 10 },
  { id: 'maker', name: 'Rite of the Maker', effect: 'speed at crafting and cooking', magic: 20 },
  { id: 'lore', name: 'Rite of Lore', effect: 'XP in every skill', magic: 30, times: 1.5 },
  { id: 'crew', name: 'Rite of the Crew', effect: 'hireling work rate', magic: 45 },
];
export const RITE_BASE = 0.06;
export const RITE_TOP = 0.1;
/** A rite you hold grows 0.2% each morning you pay for it, for 10 mornings. Changing rite starts again. */
export const RITE_STREAK = 0.002;
export const RITE_STREAK_DAYS = 10;
export const RITE_COST = 8;
export const RITE_COST_STEP = 1.15;

/**
 * Spells (2026-12-15): each removes a wait, a waste or a walk, and casts itself while you keep it on. `daily` ones cast at
 * most once a game day (20 minutes). Costs are in mana: one raw item of overflow is one mana.
 */
export type SpellId = 'raise' | 'ripen' | 'steady' | 'bounty' | 'recall' | 'shoal' | 'windfall' | 'divining' | 'banked' | 'cleancut' | 'steep' | 'wind' | 'ward';
export const SPELLS: { id: SpellId; name: string; skill: string; magic: number; cost: number; daily?: boolean; effect: string }[] = [
  { id: 'ripen', name: 'Ripen', skill: 'Farming', magic: 1, cost: 15, effect: 'Each plot you plant starts a tenth of the way grown' },
  { id: 'steady', name: 'Steady Flame', skill: 'Cooking', magic: 5, cost: 2, effect: 'Saves a dish you would have burnt' },
  { id: 'bounty', name: 'Bounty', skill: 'Farming', magic: 10, cost: 20, effect: 'Each plot you plant gives 2 extra crops' },
  { id: 'recall', name: 'Recall', skill: 'Travel', magic: 15, cost: 10, effect: 'Skips your walk home from gathering in areas past the valley that have no outpost' },
  { id: 'shoal', name: 'Call the Shoal', skill: 'Fishing', magic: 20, cost: 20, daily: true, effect: 'Starts a frenzy with your first catch while the fish are biting each day' },
  { id: 'windfall', name: 'Windfall', skill: 'Woodcutting', magic: 25, cost: 20, daily: true, effect: "Your first tree each day also gives two minutes' worth of logs" },
  { id: 'divining', name: 'Divining', skill: 'Mining', magic: 30, cost: 40, daily: true, effect: 'Your first ore each day comes with a gem, if the rock can hold one' },
  { id: 'banked', name: 'Banked Fire', skill: 'Smithing', magic: 35, cost: 20, daily: true, effect: 'Your first two minutes of smelting each day use no coal or charcoal' },
  { id: 'cleancut', name: 'Clean Cut', skill: 'Crafting', magic: 40, cost: 30, effect: "Every tenth gem you cut doesn't use up the rough gem" },
  { id: 'steep', name: 'Second Steep', skill: 'Herblore', magic: 45, cost: 20, daily: true, effect: 'Your first brew each day makes twice as many doses' },
  { id: 'raise', name: 'Raise the Frame', skill: 'Construction', magic: 50, cost: 40, daily: true, effect: "Takes 30 minutes off the stage of the town project you're working on" },
  { id: 'wind', name: 'Second Wind', skill: 'Crew', magic: 55, cost: 20, daily: true, effect: 'Your hirelings work at double speed for the first minute of each day' },
  { id: 'ward', name: 'Ward', skill: 'Combat', magic: 60, cost: 30, daily: true, effect: 'The first blow that would knock you out each day leaves you at half health instead' },
];
/** Magic levels that let you keep one more spell on. */
export const SPELL_SLOTS = [1, 25, 50, 75];
export const MANA_BASE = 100;
export const MANA_PER_LEVEL = 1;
/** Magic XP for mana spent, against enchanting by hand with as many items of your best tier (2026-12-15: at 0.5 a whole simulated game only reached Magic 5). */
export const SPELL_XP = 1.5;
/** The altar's Magic XP an item, against enchanting by hand: the same share hirelings' work gives you. */
export const ALTAR_XP = 0.25;
/** The acolyte (a hireling trade): opens at this Magic level, and carries this many spare raw items to the Sanctum at a time. */
export const ACOLYTE = { magic: 40, lot: 10, secs: 90 };
export const RIPEN = 0.1;
export const BOUNTY_EXTRA = 2;
export const WINDFALL_S = 120;
export const BANKED_S = 120;
export const CLEANCUT_EVERY = 10;
export const SECOND_WIND_S = 60;
/** Which gem Divining finds, among those your level and the rock allow: mostly the common ones. */
export const DIVINING_ODDS = { sapphire: 60, emerald: 25, ruby: 10, diamond: 5 };
