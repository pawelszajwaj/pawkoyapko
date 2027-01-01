// Ile wart jest efekt dla danej postaci. Używane w automatycznych buildach do oceny efektów spoza życzeń
// i do wypełniania wolnych gniazd. To ręcznie dobrane, przybliżone oceny (0 = bez znaczenia, 4 = bardzo dobre):
// nie ma ich w danych gry, więc można je tu śmiało poprawiać.
const WAGI = (() => {
  // stat: ważne statystyki; bron: typ broni startowej; fiz/mag/ink/dal: ataki bronią, czary, inkantacje, łuk
  const POSTACIE = {
    Wylder:    {stat:{Strength:3, Dexterity:2.5}, bron:'Greatsword', fiz:1, dwurecz:1},
    Guardian:  {stat:{Strength:3, Dexterity:2}, bron:'Halberd', fiz:1, garda:1},
    Ironeye:   {stat:{Dexterity:3, Arcane:2}, bron:'Bow', fiz:1, dal:1},
    Duchess:   {stat:{Intelligence:3, Dexterity:2.5, Mind:2}, bron:'Dagger', fiz:1, mag:1},
    Raider:    {stat:{Strength:3}, bron:'Greataxe', fiz:1, dwurecz:1},
    Revenant:  {stat:{Faith:3, Intelligence:1.5, Mind:2.5}, bron:'Claw', ink:1},
    Recluse:   {stat:{Intelligence:3, Faith:3, Mind:3}, bron:'Staff', mag:1, ink:1},
    Executor:  {stat:{Dexterity:3, Arcane:3}, bron:'Katana', fiz:1},
    Scholar:   {stat:{Arcane:3, Intelligence:2, Mind:2}, bron:'Thrusting Sword', fiz:1},
    Undertaker:{stat:{Strength:3, Faith:2.5}, bron:'Hammer', fiz:1, ink:1, dwurecz:1},
  };
  const WSPOLNE = {Vigor:2, Endurance:1.5, Poise:1, Mind:.5};
  const STATY = ['Vigor', 'Mind', 'Endurance', 'Strength', 'Dexterity', 'Intelligence', 'Faith', 'Arcane', 'Poise'];
  const stat = (p, s) => p.stat[s] ?? WSPOLNE[s] ?? 0;

  // pierwsza pasująca reguła wygrywa: [wzorzec nazwy, wartość albo funkcja postaci]
  const REGULY = [
    // Daybreak
    [/^Attack power permanently increased for objectives/, 4], [/^Max HP and damage negation increased/, 3.5], [/^Max stamina and poise/, 2],
    [/^Max FP, runes/, p => p.mag || p.ink ? 2.5 : 1], [/^Arcane and all resistances/, p => stat(p, 'Arcane') ? 2 : .7],
    [/^Improved (Sorceries (and|&) Incantations|Charged Spells)/, p => p.mag || p.ink ? 3 : 0],
    [/Randomly Increased or Decreased/, 0], [/^Improved Thrown Consumables|weapon-throwing/, .5],
    [/^Attack power increased for each evergaol/, 4], [/^Attack power increased for each Night Invader/, 3],
    [/^Physical Attack Up/, p => p.fiz ? 4 : .5], [/^Improved Melee Attack Power/, p => p.fiz && !p.dal ? 4 : .5],
    [/^Improved Ranged Weapon|^Projectile Damage/, p => p.dal ? 4 : 0],
    [/^Improved Affinity Attack/, p => p.mag || p.ink ? 3 : 1],
    [/^(Improved )?Magic Attack Power/, p => p.mag ? 3 : .5],
    [/^(Improved )?(Fire|Lightning|Holy) Attack Power/, p => p.ink ? 2 : .5],
    [/^Improved Sorceries|^Improved Charged Sorceries/, p => p.mag ? 3 : 0], [/^Improved Incantations|^Improved Charged Incantation/, p => p.ink ? 3 : 0],
    [/^Improved .* [Ss]orcery$/, p => p.mag ? 1 : 0], [/^Improved .* Incantations$/, p => p.ink ? 1 : 0],
    [/Spell|While Casting/, p => p.mag || p.ink ? 2 : 0],
    [/^Successive Attacks Boost/, p => p.fiz ? 3 : .5], [/^Taking attacks improves/, 2],
    [/^Improved Skill Attack Power/, p => p.fiz ? 2 : 1],
    [/Two-Handing/, p => p.dwurecz ? 2 : 0],
    [/^Improved (Initial Standard|Charge|Jump|Dash|Rolling|Chain Attack|Critical)/, p => p.fiz && !p.dal ? 1.5 : 0],
    [/[Gg]uard/, p => p.garda ? 3 : .3],
    [/^Improved Attack Power at (Full|Low) HP/, 2],
    [/^Character Skill Cooldown|^Ultimate Art (Auto )?Charge$/, 3], [/^Defeating enemies fills more of the Art/, 2], [/^Critical hits fill/, 1],
    [/^Increased Maximum HP|^Max HP increased/, 3], [/^HP Restoration upon (Landing|Successive)|^Continuous HP Recovery|^Partial HP Restoration/, 2.5],
    [/^Improved Flask HP|^Defeating Enemies Restores HP/, 1.5], [/[Ss]tamina/, 1],
    [/FP/, p => p.mag || p.ink ? 2 : .5],
    [/Physical Damage Negation/, 2], [/Affinity Damage Negation|Damage Negation at/, 1.5], [/Damage Negation|Negate Damage/, .7],
    [/^Stonesword Key/, 1.5], [/^Runes and Item|rune/, 1], [/Resistance$/, .2],
  ];
  const BRONIE = /(Light Greatsword|Great Katana|Backhand Blade|Perfume Bottle|Dagger|Straight Sword|Curved Greatsword|Heavy Thrusting Sword|Thrusting Sword|Great Hammer|Great Spear|Greatbow|Greataxe|Greatsword|Colossal Sword|Colossal Weapon|Curved Sword|Katana|Twinblade|Axe|Hammer|Flail|Spear|Halberd|Reaper|Fist|Claw|Whip|Crossbow|Bow|Ballista|Small Shield|Medium Shield|Greatshield|Stave|Staff|Sacred Seal|Torch)/;

  /** wartość rodziny efektu (bez poziomu) dla postaci */
  function efekt(nazwa, kategoria, hero){
    const p = POSTACIE[hero];
    if (STATY.includes(nazwa)) return stat(p, nazwa);
    if (slabsze.has(nazwa)) return /[Ss]orcery$/.test(nazwa) ? (p.mag ? .2 : 0) : p.ink ? .2 : 0;
    if (kategoria === hero) return /Reduced (?!FP)/.test(nazwa) && /^\[\w+\] Improved/.test(nazwa) ? -2 : 4;
    // zmiana skilla/żywiołu broni startowej: rzecz gustu, więc bez punktów (można dodać do życzeń)
    if (/^Starting armament|^Changes compatible/.test(nazwa)) return 0;
    if (/^Dormant Power|^Improved Attack Power with 3\+|Up with 3\+|^HP Restoration upon .* Attacks$|^FP Restoration upon .* Attacks$|^Improved .* Attack Power$/.test(nazwa)) {
      const b = nazwa.match(BRONIE)?.[1];
      if (b) return b.replace('Stave', 'Staff') !== p.bron ? 0 : /^Improved .* Attack Power$/.test(nazwa) ? 3 : /^HP/.test(nazwa) ? 2 : 1;
    }
    if (/in possession at start/.test(nazwa) && !/^Stonesword/.test(nazwa)) return .2;
    const r = REGULY.find(([wz]) => wz.test(nazwa));
    return r ? (typeof r[1] === 'function' ? r[1](p) : r[1]) : .3;
  }
  /** ile kosztuje klątwa */
  function klatwa(nazwa, hero){
    const p = POSTACIE[hero], s = STATY.filter(x => nazwa.includes(x));
    if (/^Reduced/.test(nazwa) && s.length) return 1 + s.reduce((n, x) => n + stat(p, x), 0);
    return /^Continuous HP Loss|^Lower Attack/.test(nazwa) ? 7 : /Rune Acquisition/.test(nazwa) ? 2 : 4;
  }
  // procenty wg eldenring.wiki.gg (Nightreign:Effects, grudzień 2026), kolejno: bez plusa, +1, +2, +3, +4
  const PROCENTY = {'Improved Sorceries and Incantations':[6, 10, 12], 'Physical Attack Up':[4, 5, 6, 10.5, 12], 'Improved Affinity Attack Power':[5, 8, 10]};
  for (const z of ['Magic', 'Fire', 'Lightning', 'Holy']) PROCENTY[z + ' Attack Power Up'] = [4.5, 5.5, 6.5, 10.5, 12];
  /** mnożnik za poziom efektu: z procentów, a gdy ich nie znamy, +1 = 130%, +2 = 160%… */
  const poziom = (nazwa, p) => PROCENTY[nazwa]?.[p] ? PROCENTY[nazwa][p] / PROCENTY[nazwa][0] : 1 + .3 * p;
  // Czy efekt sumuje się sam ze sobą. Źródła: eldenring.wiki.gg (Nightreign:Effects) i relics.pages.dev/compendium, grudzień 2026.
  // NIE: źródła mówią, że druga sztuka nic nie daje (tak samo wszystkie efekty postaci: [Wylder] itd.).
  const NIE = [
    /^Starting armament|^Changes compatible|^Dormant Power|with 3\+/, /^(HP|FP) Restoration upon (?!Successive|Landing|Thrusting Counter)/,
    /for each/, /^Switching Weapons|^Taking attacks|^Status Ailment|^Guard counter is given|grease items/, /in Vicinity/,
    /^Improved Poise & Damage|^Continuous FP Recovery|^Slowly restore/, /^Critical Hits Earn|Inflict Rot|^Draw enemy|^Occasionally Nullify|fills? more of the Art/,
    /^Treasure marked|rune discount|^Flask Also Heals|^Items confer|^Stonesword Key/i, /^(Successive )?Attacks (Summon|Release|Call|Unleash|Generate)|Periodical/,
  ];
  // NIEPEWNE: źródła się różnią, brakuje danych albo zwykle wystarcza jedna sztuka (przedmioty na start)
  const NIEPEWNE = [
    /Totem Stela|-afflicted enemy|^HP Recovery From|^Partial HP|^Stamina Recovery upon|Thrusting Counterattack/, /in possession at start|^Gesture/,
    /Follows? Charge Attacks|While Walking|Surge Sprint|Produces? a /,
    /^Successive Attacks Negate|^Taking Damage|^Dmg Negation Up|^Successful Guarding Ups|^Defeating Enemies Restores/,
  ];
  // Daybreak: arkusz autorów moda mówi wprost, co się sumuje ('tak', 'nie', 'poziomy' = tylko różne poziomy), i ma pierwszeństwo.
  // slabsze: szkoły czarów, które mod osłabił z 12% do 2,5%
  let zArkusza = new Map(), slabsze = new Set();
  function ustaw(D){
    const wpisy = Object.entries(D.opisy || {});
    zArkusza = new Map(wpisy.filter(x => x[1][0][0]).map(([f, o]) => [D.fams[f].join('|'), o[0][0]]));
    slabsze = new Set(wpisy.filter(x => /^\+2\.5% attack power for spells/.test(x[1][0][1])).map(([f]) => D.fams[f][0]));
  }
  const arkusz = (nazwa, kategoria) => zArkusza.get(nazwa + '|' + kategoria);
  // o klątwach z oryginalnej gry źródła nic nie mówią, więc wszystkie są niepewne
  const nieSumuje = (nazwa, kategoria) => kategoria in POSTACIE || (arkusz(nazwa, kategoria) ?? '') === 'nie' || !arkusz(nazwa, kategoria) && (kategoria !== 'Klątwy' && NIE.some(r => r.test(nazwa)));
  const sumuje = (nazwa, kategoria) => arkusz(nazwa, kategoria) ? arkusz(nazwa, kategoria) === 'tak' : kategoria !== 'Klątwy' && !nieSumuje(nazwa, kategoria) && !NIEPEWNE.some(r => r.test(nazwa));
  return {efekt, klatwa, sumuje, nieSumuje, arkusz, ustaw, poziom, PROCENTY, STATY};
})();
if (typeof module !== 'undefined') module.exports = WAGI;
