// Spud Adventure campaign rules: save file, unlocks, stars and rewards. No screen code here.
// Works in the browser (window.Adventure) and in Node (tests.js).
(function (root) {
  const SCHEMA = 1;

  function fresh(adv) {
    const start = [...adv.startingCollection];
    return { schemaVersion: SCHEMA, currentChapter: adv.chapters[0].id, currentBattle: adv.chapters[0].battles[0].id,
      completedBattles: [], battleStarRecords: {}, totalStars: 0, spudCoins: 0, crownFragments: [],
      unlockedCharacters: start, selectedTeam: start.slice(0, 4), claimedRewards: [], unlockedAchievements: [],
      campaignCompleted: false, championModeUnlocked: false, seenOpening: false,
      champion: { completedBattles: [], battleStarRecords: {} } };
  }

  // Read a saved game, keeping only values that make sense; anything broken falls back to a fresh start.
  function load(raw, adv, knownIds) {
    const base = fresh(adv);
    let s; try { s = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { s = null; }
    if (!s || typeof s !== 'object' || s.schemaVersion !== SCHEMA) return base;
    const battleIds = new Set(adv.chapters.flatMap(c => c.battles.map(b => b.id)));
    const known = new Set(knownIds);
    const list = (v, ok) => Array.isArray(v) ? [...new Set(v.filter(ok))] : [];
    const stars = v => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {})
      .filter(([k, n]) => battleIds.has(k) && Number.isInteger(n) && n >= 1 && n <= 3));
    const out = { ...base,
      completedBattles: list(s.completedBattles, b => battleIds.has(b)),
      battleStarRecords: stars(s.battleStarRecords),
      spudCoins: Number.isInteger(s.spudCoins) && s.spudCoins >= 0 ? s.spudCoins : 0,
      crownFragments: list(s.crownFragments, n => [1, 2, 3, 4, 5].includes(n)),
      unlockedCharacters: [...new Set([...base.unlockedCharacters, ...list(s.unlockedCharacters, id => known.has(id))])],
      claimedRewards: list(s.claimedRewards, b => battleIds.has(b)),
      unlockedAchievements: list(s.unlockedAchievements, a => adv.achievements.some(x => x.id === a)),
      campaignCompleted: s.campaignCompleted === true, championModeUnlocked: s.championModeUnlocked === true,
      seenOpening: s.seenOpening === true,
      champion: { completedBattles: list(s.champion && s.champion.completedBattles, b => battleIds.has(b)),
        battleStarRecords: stars(s.champion && s.champion.battleStarRecords) } };
    out.selectedTeam = validTeam(s.selectedTeam, out.unlockedCharacters) ? [...s.selectedTeam] : out.unlockedCharacters.slice(0, 4);
    out.totalStars = countStars(out);
    const next = nextBattle(out, adv);
    if (next) { out.currentChapter = next.chapter.id; out.currentBattle = next.battle.id; }
    else if (battleIds.has(s.currentBattle)) { // campaign finished: keep where they ended
      out.currentBattle = s.currentBattle; out.currentChapter = adv.chapters.find(c => c.battles.some(b => b.id === s.currentBattle)).id;
    }
    return out;
  }

  const validTeam = (team, unlocked) => Array.isArray(team) && team.length === 4 && new Set(team).size === 4 && team.every(id => unlocked.includes(id));
  const countStars = (s, champion) => Object.values((champion ? s.champion : s).battleStarRecords).reduce((a, n) => a + n, 0);
  const done = (s, id, champion) => (champion ? s.champion : s).completedBattles.includes(id);

  function chapterUnlocked(s, ch, champion) {
    if (champion) return s.championModeUnlocked;
    return !ch.unlockRequirement || done(s, ch.unlockRequirement);
  }
  function battleUnlocked(s, ch, i, champion) {
    return chapterUnlocked(s, ch, champion) && (i === 0 || done(s, ch.battles[i - 1].id, champion) || done(s, ch.battles[i].id, champion));
  }
  // locked, available, in_progress, completed, mastered (all 15 stars)
  function chapterState(s, ch, champion) {
    if (!chapterUnlocked(s, ch, champion)) return 'locked';
    const rec = (champion ? s.champion : s).battleStarRecords;
    if (ch.battles.every(b => rec[b.id] === 3)) return 'mastered';
    if (done(s, ch.battles[ch.battles.length - 1].id, champion)) return 'completed';
    return ch.battles.some(b => done(s, b.id, champion)) ? 'in_progress' : 'available';
  }
  function nextBattle(s, adv, champion) {
    for (const chapter of adv.chapters) for (const [i, battle] of chapter.battles.entries())
      if (!done(s, battle.id, champion) && battleUnlocked(s, chapter, i, champion)) return { chapter, battle, index: i };
    return null;
  }

  // Computer skill for a battle: chapter difficulty, with bosses one step harder. Champion's Challenge is all boss.
  function level(ch, i, champion) {
    if (champion) return 'boss';
    const boss = !!ch.battles[i].boss, late = i >= 2;
    return {
      easy: boss ? 'normal' : 'easy',
      easy_normal: boss || late ? 'normal' : 'easy',
      normal: boss ? 'hard' : 'normal',
      normal_hard: boss || late ? 'hard' : 'normal',
      hard: boss ? 'boss' : 'hard',
    }[ch.difficulty] || 'normal';
  }

  // Stars for the player on side 0 of a finished match: win, 2+ Spuds left, 6+ Hearts left.
  function starsFor(state) {
    if (!state.result || state.result.winner !== 0) return 0;
    const me = state.players[0], alive = me.spuds.filter(sp => !sp.mashed).length;
    return 1 + (alive >= 2 ? 1 : 0) + (me.hearts >= 6 ? 1 : 0);
  }

  // Record a finished battle. Returns a new save (the old one is not changed) and what was earned.
  // First-victory rewards are paid once: claimedRewards stops coins, unlocks and fragments being paid twice.
  function record(s, adv, battleId, stars, champion) {
    const chapter = adv.chapters.find(c => c.battles.some(b => b.id === battleId));
    const battle = chapter.battles.find(b => b.id === battleId);
    const n = JSON.parse(JSON.stringify(s)), side = champion ? n.champion : n;
    const got = { stars, bestBefore: side.battleStarRecords[battleId] || 0, coins: 0, unlock: null, fragment: null,
      achievements: [], firstWin: false, ending: false, championUnlocked: false };
    if (stars < 1) return { save: n, got };
    side.battleStarRecords[battleId] = Math.max(got.bestBefore, stars);
    if (!side.completedBattles.includes(battleId)) side.completedBattles.push(battleId);
    if (!champion && !n.claimedRewards.includes(battleId)) {
      got.firstWin = true;
      n.claimedRewards.push(battleId);
      got.coins = battle.rewardCoins || 0; n.spudCoins += got.coins;
      if (battle.unlockCharacter && !n.unlockedCharacters.includes(battle.unlockCharacter)) {
        got.unlock = battle.unlockCharacter; n.unlockedCharacters.push(got.unlock);
      }
      if (battle.crownFragment && !n.crownFragments.includes(battle.crownFragment)) {
        got.fragment = battle.crownFragment; n.crownFragments.push(got.fragment);
      }
      if (battle.unlockCampaignEnding) { got.ending = true; n.campaignCompleted = true; }
      if (battle.unlockChampionMode && !n.championModeUnlocked) { got.championUnlocked = true; n.championModeUnlocked = true; }
    }
    n.totalStars = countStars(n);
    const bossDone = k => done(n, adv.chapters[k].battles[4].id);
    const earned = {
      win_first_battle: n.completedBattles.length > 0,
      complete_chapter_1: bossDone(0), complete_chapter_2: bossDone(1), complete_chapter_3: bossDone(2),
      complete_chapter_4: bossDone(3), complete_chapter_5: bossDone(4),
      collect_all_24_characters: n.unlockedCharacters.length >= 24,
      collect_all_75_stars: n.totalStars >= 75,
    };
    for (const a of adv.achievements)
      if (earned[a.condition] && !n.unlockedAchievements.includes(a.id)) { n.unlockedAchievements.push(a.id); got.achievements.push(a); }
    const next = nextBattle(n, adv);
    if (next) { n.currentChapter = next.chapter.id; n.currentBattle = next.battle.id; }
    return { save: n, got };
  }

  const api = { fresh, load, validTeam, countStars, chapterUnlocked, battleUnlocked, chapterState, nextBattle, level, starsFor, record };
  if (typeof module !== 'undefined') module.exports = api; else root.Adventure = api;
})(this);
