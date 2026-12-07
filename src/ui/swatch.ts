// Dev-only swatch of material icons (swatch.html). Not part of the build.
import './style.css';
import { ITEMS, type ItemId } from '../core/data';
import { ic, gi, installIconSprite, type UiIcon } from './icons';

const GROUPS: [string, ItemId[]][] = [
  ['Ore and stone', ['stone', 'clay', 'coal', 'bronzeOre', 'ironOre', 'titaniumOre', 'cobaltOre', 'silverOre', 'goldOre']],
  ['Bars', ['bronzeBar', 'ironBar', 'steelBar', 'titaniumBar', 'cobaltBar', 'silverBar', 'goldBar', 'charcoal']],
  ['Timber', ['softwood', 'hardwood', 'exotic', 'planks', 'hardPlanks', 'exoticPlanks']],
  ['Parts', ['rivets', 'nails', 'pipes', 'hinges', 'gears', 'bearings', 'bricks', 'fireClay', 'firebricks']],
  ['Gear', ['bronzeWeapon', 'ironBody', 'steelShield', 'titaniumHelm', 'cobaltWeapon']],
  ['Farm', ['potato', 'flax', 'wheat', 'tomato', 'hemp', 'glimmerleaf', 'marshmint', 'emberthyme', 'cord', 'rope', 'doses']],
  ['Fish and food', ['shrimp', 'salmon', 'tuna', 'shrimpHash', 'shrimpDumplings', 'shrimpPomodoro', 'salmonCroute', 'salmonTomato', 'tunaFlatbread', 'tunaTomato']],
  ['Gems and drops', ['sapphire', 'cutSapphire', 'ruby', 'cutRuby', 'emerald', 'cutEmerald', 'silverJewelry', 'goldJewelry', 'bones', 'boarHide', 'wolfFang', 'goblinEar', 'bonemeal', 'leather', 'lurkerScale', 'lures', 'moonpearl']],
];

const UI_GROUPS: [string, [UiIcon, string][]][] = [
  ['Tools and travel', [['pickaxe', 'Pickaxe'], ['axe', 'Axe'], ['rod', 'Fishing tool'], ['pack', 'Pack / hauling'], ['drop', 'Dropping'], ['cart', 'Handcart'], ['straps', 'Pack straps'], ['compass', 'Explore area'], ['unknown', 'Something unknown']]],
  ['People and places', [['hireling', 'Hireling'], ['camp', 'Camp'], ['town', 'Town'], ['project', 'Town project'], ['built', 'Built project'], ['road', 'Roads'], ['strongroom', 'Strongroom'], ['storage', 'Storage'], ['combat', 'Combat']]],
  ['Progress', [['crown', 'Crowns'], ['quest', 'Quest'], ['map', 'Discovery'], ['book', 'Research'], ['books', 'Keep book'], ['trophy', 'Trophy'], ['sparkle', 'Enchant / secret'], ['candle', 'Altar / legacy'], ['heirloom', 'Heirloom'], ['ring', 'Ring'], ['potion', 'Buffs'], ['bonemeal', 'Bonemeal']]],
  ['Clock and tabs', [['morning', 'Morning'], ['day', 'Day'], ['evening', 'Evening'], ['night', 'Night'], ['tabWork', 'Work tab'], ['tabCamp', 'Camp tab'], ['skills', 'Skills tab'], ['tabTown', 'Town tab'], ['tabCrew', 'Crew tab'], ['tabStore', 'Storage tab'], ['tabMore', 'Journal tab']]],
];
const uiCell = ([k, label]: [UiIcon, string]) => `<div class="sw"><span class="new">${gi(k)}</span><span class="nm">${label}</span></div>`;
const cell = (id: ItemId) =>
  `<div class="sw"><span class="emo">${ITEMS[id].icon}</span><span class="new">${ic(id)}</span><span class="nm">${ITEMS[id].name}</span></div>`;
const sheet = (theme: string) =>
  `<section data-theme-box="${theme}" class="sheet"><h2>${theme === 'dark' ? 'Dark' : 'Light'} theme</h2>${GROUPS.map(([g, ids]) => `<h3>${g}</h3><div class="grid">${ids.map(cell).join('')}</div>`).join('')}${UI_GROUPS.map(([g, xs]) => `<h3>${g}</h3><div class="grid">${xs.map(uiCell).join('')}</div>`).join('')}</section>`;

const style = document.createElement('style');
style.textContent = `
body { margin: 0; padding: 16px; font-family: 'Source Sans 3', system-ui, sans-serif; }
#out { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 620px), 1fr)); gap: 16px; }
.sheet { padding: 12px 16px; border-radius: 8px; background: var(--panel); color: var(--ink); border: 1px solid var(--line); }
.sheet h2 { margin: 0 0 4px; font-size: 16px; } .sheet h3 { margin: 10px 0 4px; font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 4px; }
.sw { display: flex; align-items: center; gap: 6px; padding: 3px 6px; background: var(--panel-2); border-radius: 6px; font-size: 13px; }
.sw .emo { width: 22px; text-align: center; opacity: .55; font-size: 16px; } .sw .new .gi { width: 24px; height: 24px; vertical-align: middle; }
.sw .nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
`;
document.head.append(style);
installIconSprite();
document.getElementById('out')!.innerHTML = sheet('light') + sheet('dark');
// Theme variables are on :root, so copy the dark values onto the dark sheet.
const dark = document.querySelector<HTMLElement>('[data-theme-box="dark"]')!;
Object.entries({ '--panel': '#142129', '--panel-2': '#1a2b34', '--ink': '#dbe8ec', '--muted': '#8aa3ad', '--line': '#263943', '--gi-edge': 'rgba(0,0,0,0.7)', '--gi-edge-dk': 'rgba(219,232,236,0.5)' })
  .forEach(([k, v]) => dark.style.setProperty(k, v));
const light = document.querySelector<HTMLElement>('[data-theme-box="light"]')!;
Object.entries({ '--panel': '#f7fafa', '--panel-2': '#e2eaec', '--ink': '#16242b', '--muted': '#5d717a', '--line': '#cfdadd', '--gi-edge': 'rgba(22,36,43,0.55)', '--gi-edge-dk': 'rgba(22,36,43,0.55)' })
  .forEach(([k, v]) => light.style.setProperty(k, v));
