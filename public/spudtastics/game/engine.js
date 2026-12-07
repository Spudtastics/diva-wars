// SPUDTASTICS rules engine — Starter Revision 1.1 with every ability from the printed SP01 cards. Pure state + intents; no UI.
// Works in the browser (window.Spud) and in Node (require).
(function (root) {
  const ABILITY = {
    MEGA: 'SP01-001', STOMP: 'SP01-003', SLING: 'SP01-004', YAM: 'SP01-010',
    DASH: 'SP01-012', HEAL: 'SP01-016', SHIELD: 'SP01-017', STUN: 'SP01-020',
  };
  // How each printed ability plays here. Kinds:
  //  boost   — ATTACK {boost:true}: extra Power, or ignore Defense, for that attack
  //  swap    — ABILITY {target: own Backup}: change places without using the normal switch (def: +Defense to the Spud coming in)
  //  heal    — ABILITY {target: own Spud}: restore Health (self: only itself; early: before switching or attacking)
  //  healAll — ABILITY: restore Health to every living friendly Spud
  //  shield  — ABILITY {target: own Backup}: next incoming attack does 2 less
  //  guard   — ABILITY {target: own Backup}: +Defense until the end of your next turn
  //  weaken  — ABILITY {target: opposing Spud}: −Power until the end of its controller's next turn
  //  drain   — ABILITY {target: opposing Spud}, after attacking: move 1 Power to this Spud until the end of your next turn
  //  entry   — automatic: the next time one of your Backups becomes Active, it gets the bonus
  //  yam/stun/dash/draw/rescue — reaction prompts during an attack (REACT)
  // `before`: only before attacking. Mashed Knight has no printed ability text yet, so it has none.
  const ABILITIES = {
    'SP01-001': { kind: 'boost', power: 3 },
    'SP01-002': { kind: 'heal', amount: 3, before: true },
    'SP01-003': { kind: 'boost', pierce: true },
    'SP01-004': { kind: 'swap' },
    'SP01-005': { kind: 'entry', hp: 1, def: 1, lasting: true },
    'SP01-006': { kind: 'entry', power: 2 },
    'SP01-008': { kind: 'swap' }, // shortcut: "Support Zone / Diva Zone" read as a free switch out; confirm the intended effect
    'SP01-009': { kind: 'entry', hp: 1, power: 1 },
    'SP01-010': { kind: 'yam' },
    'SP01-011': { kind: 'weaken', power: 2, before: true },
    'SP01-012': { kind: 'dash' },
    'SP01-013': { kind: 'guard', def: 2 },
    'SP01-014': { kind: 'heal', amount: 2, self: true, early: true },
    'SP01-015': { kind: 'boost', power: 2 },
    'SP01-016': { kind: 'heal', amount: 2 },
    'SP01-017': { kind: 'shield', before: true },
    'SP01-018': { kind: 'swap', def: 2 },
    'SP01-019': { kind: 'draw' },
    'SP01-020': { kind: 'stun' },
    'SP01-021': { kind: 'boost', power: 2, coin: true },
    'SP01-022': { kind: 'healAll', amount: 1, before: true },
    'SP01-023': { kind: 'rescue' },
    'SP01-024': { kind: 'drain', after: true },
  };
  const ab = sp => ABILITIES[sp.id] || null;
  const kindOf = sp => (ab(sp) || {}).kind;
  const FOE_TARGET = new Set(['weaken', 'drain']);

  function newGame(data, teams, names, first) {
    const byId = Object.fromEntries(data.characters.map(c => [c.id, c]));
    return {
      rulesVersion: data.rulesVersion, dataVersion: data.dataVersion,
      players: teams.map((t, p) => ({
        name: names[p], team: t.name, hearts: data.startingHearts, active: null,
        spuds: t.ids.map(id => {
          const c = byId[id];
          return { id, name: c.name, max: c.stats.health, hp: c.stats.health, power: c.stats.power,
            def: c.stats.defense, used: false, yamTurn: null, shield: 0, stunTurn: null, mashed: false, temp: [] };
        }),
      })),
      first, turn: first, turnNo: 1, phase: 'setup',
      switched: false, attacked: false, pending: null, drawOffer: null, result: null, log: [],
    };
  }

  const other = p => 1 - p;
  const living = pl => pl.spuds.map((s, i) => i).filter(i => !pl.spuds[i].mashed);
  const activeSpud = (s, p) => s.players[p].spuds[s.players[p].active];
  const log = (s, msg) => s.log.push(msg);
  // "Until the end of your next turn", seen from player p.
  const untilNext = (s, p) => s.turnNo + (s.turn === p ? 2 : 1);

  // Temporary stat change; undone at the end of turn `until`.
  function buff(sp, ch, until) {
    sp.power += ch.power || 0; sp.def += ch.def || 0;
    if (ch.hp) { sp.max += ch.hp; sp.hp += ch.hp; }
    sp.temp.push({ power: ch.power || 0, def: ch.def || 0, hp: ch.hp || 0, until });
  }

  function act(s, p, intent) {
    const err = check(s, p, intent);
    if (err) return { ok: false, error: err };
    apply(s, p, intent);
    return { ok: true };
  }

  function check(s, p, it) {
    const pl = s.players[p];
    if (s.phase === 'over') return 'The match is over.';
    if (it.type === 'CONCEDE') return null;
    if (it.type === 'OFFER_DRAW') return s.phase === 'play' && !s.pending && s.drawOffer === null ? null : 'Cannot offer a draw now.';
    if (it.type === 'ACCEPT_DRAW' || it.type === 'DECLINE_DRAW') return s.drawOffer === other(p) ? null : 'No draw offer to answer.';
    if (s.phase === 'setup') {
      if (it.type !== 'SELECT_ACTIVE') return 'Choose your starting Active Spud first.';
      if (pl.active !== null) return 'You already chose.';
      return pl.spuds[it.slot] ? null : 'No such Spud.';
    }
    if (s.pending) {
      if (s.pending.player !== p) return 'Waiting for the other player.';
      if (s.pending.kind === 'replace') {
        if (it.type !== 'REPLACE') return 'Choose a new Active Spud.';
        return pl.spuds[it.slot] && !pl.spuds[it.slot].mashed ? null : 'Pick a living Backup.';
      }
      if (it.type !== 'REACT') return 'Answer the ability prompt first.';
      if (it.use && s.pending.kind === 'dash') {
        const sp = pl.spuds[it.slot];
        if (!sp || sp.mashed || it.slot === pl.active) return 'Pick a living Backup to switch with.';
      }
      return null;
    }
    if (s.turn !== p) return 'Not your turn.';
    const me = activeSpud(s, p), a = ab(me);
    switch (it.type) {
      case 'SWITCH': {
        if (s.switched) return 'You already switched this turn.';
        if (s.attacked) return 'Switch before attacking.';
        const sp = pl.spuds[it.slot];
        return sp && !sp.mashed && it.slot !== pl.active ? null : 'Pick a living Backup.';
      }
      case 'ATTACK':
        if (s.attacked) return 'You already attacked this turn.';
        if (me.stunTurn !== null) return `${me.name} is Stunned and cannot attack this turn.`;
        if (it.boost && !(a && a.kind === 'boost' && !me.used)) return 'That ability is not available.';
        return null;
      case 'ABILITY': {
        if (!a || ['boost', 'entry', 'yam', 'stun', 'dash', 'draw', 'rescue'].includes(a.kind)) return 'This ability is not used this way.';
        if (me.used) return 'Ability already used.';
        if (a.before && s.attacked) return 'Use this ability before attacking.';
        if (a.after && !s.attacked) return 'Use this ability after attacking.';
        if (a.early && (s.attacked || s.switched)) return 'Use this ability at the start of your turn.';
        if (a.kind === 'healAll')
          return living(pl).some(i => pl.spuds[i].hp < pl.spuds[i].max) ? null : 'Everyone is at full Health.';
        const t = (FOE_TARGET.has(a.kind) ? s.players[other(p)] : pl).spuds[it.target];
        if (!t || t.mashed) return FOE_TARGET.has(a.kind) ? 'Pick a living opposing Spud.' : 'Pick a living Spud.';
        if (FOE_TARGET.has(a.kind)) return t.power > 0 ? null : `${t.name} has no Power to take.`;
        if (a.kind === 'heal') {
          if (a.self && it.target !== pl.active) return `${me.name} can only heal itself.`;
          return t.hp < t.max ? null : `${t.name} is already at full Health.`;
        }
        return it.target !== pl.active ? null : 'Pick a living Backup.'; // swap, shield, guard
      }
      case 'END_TURN': return null;
    }
    return 'Unknown action.';
  }

  // A Backup has just become Active for player p: fire any unused "when you play a Backup Spud" ability.
  function enter(s, p, slot) {
    const pl = s.players[p], sp = pl.spuds[slot];
    pl.spuds.forEach((src, i) => {
      const a = ab(src);
      if (!a || a.kind !== 'entry' || src.used || src.mashed || i === slot) return;
      src.used = true;
      if (a.lasting) { sp.max += a.hp || 0; sp.hp += a.hp || 0; sp.def += a.def || 0; }
      else buff(sp, a, untilNext(s, p));
      const bits = [a.hp && `+${a.hp} Health`, a.power && `+${a.power} Power`, a.def && `+${a.def} Defense`].filter(Boolean).join(' and ');
      log(s, `${src.name}'s ability: ${sp.name} gets ${bits}${a.lasting ? '' : ' until the end of their next turn'}.`);
    });
  }
  function setActive(s, p, slot) { const pl = s.players[p]; if (pl.active === slot) return; pl.active = slot; enter(s, p, slot); }

  function apply(s, p, it) {
    const pl = s.players[p];
    switch (it.type) {
      case 'CONCEDE': log(s, `${pl.name} concedes.`); return end(s, other(p), 'concession');
      case 'OFFER_DRAW': s.drawOffer = p; return log(s, `${pl.name} offers a draw.`);
      case 'DECLINE_DRAW': s.drawOffer = null; return log(s, `${pl.name} declines the draw.`);
      case 'ACCEPT_DRAW': log(s, `${pl.name} accepts the draw.`); return end(s, null, 'agreed draw');
      case 'SELECT_ACTIVE':
        pl.active = it.slot;
        if (s.players.every(x => x.active !== null)) {
          s.phase = 'play';
          log(s, `${s.players[s.turn].name} won the coin flip and goes first.`);
        }
        return;
      case 'SWITCH':
        s.switched = true;
        log(s, `${pl.name} switches ${activeSpud(s, p).name} out for ${pl.spuds[it.slot].name}.`);
        return setActive(s, p, it.slot);
      case 'ABILITY': return useAbility(s, p, it);
      case 'ATTACK': return startAttack(s, p, !!it.boost);
      case 'END_TURN': return endTurn(s);
      case 'REACT': return react(s, p, it);
      case 'REPLACE':
        s.pending = null;
        log(s, `${pl.name} sends in ${pl.spuds[it.slot].name}.`);
        setActive(s, p, it.slot);
        return resume(s);
    }
  }

  function useAbility(s, p, it) {
    const pl = s.players[p], me = activeSpud(s, p), a = ab(me), A = s.players[other(p)];
    const name = abilityName(s, me);
    me.used = true;
    switch (a.kind) {
      case 'swap': {
        const t = pl.spuds[it.target];
        log(s, `${me.name} uses ${name} and swaps with ${t.name}.`);
        setActive(s, p, it.target);
        if (a.def) { buff(t, { def: a.def }, untilNext(s, p)); log(s, `${t.name} gains +${a.def} Defense until the end of your next turn.`); }
        return;
      }
      case 'heal': {
        const t = pl.spuds[it.target], gain = Math.min(a.amount, t.max - t.hp); t.hp += gain;
        return log(s, `${me.name} uses ${name}: ${t.name} heals ${gain} (now ${t.hp}/${t.max}).`);
      }
      case 'healAll': {
        living(pl).forEach(i => { const t = pl.spuds[i]; t.hp = Math.min(t.max, t.hp + a.amount); });
        return log(s, `${me.name} uses ${name}: every Spud on the team heals ${a.amount}.`);
      }
      case 'shield': {
        const t = pl.spuds[it.target]; t.shield = 2;
        return log(s, `${me.name} uses ${name}: ${t.name} gains a 2-damage shield.`);
      }
      case 'guard': {
        const t = pl.spuds[it.target]; buff(t, { def: a.def }, untilNext(s, p));
        return log(s, `${me.name} uses ${name}: ${t.name} gains +${a.def} Defense until the end of your next turn.`);
      }
      case 'weaken': {
        const t = A.spuds[it.target], loss = Math.min(a.power, t.power); buff(t, { power: -loss }, untilNext(s, other(p)));
        return log(s, `${me.name} uses ${name}: ${t.name} loses ${loss} Power until the end of its next turn.`);
      }
      case 'drain': {
        const t = A.spuds[it.target], until = untilNext(s, p);
        buff(t, { power: -1 }, until); buff(me, { power: 1 }, until);
        return log(s, `${me.name} uses ${name}: takes 1 Power from ${t.name} until the end of your next turn.`);
      }
    }
  }

  let abilityNames = {};
  const abilityName = (s, sp) => abilityNames[sp.id] || 'its ability';

  function startAttack(s, p, boost) {
    const q = other(p), me = activeSpud(s, p), foe = activeSpud(s, q), a = ab(me);
    s.attacked = true;
    let power = me.power, pierce = false;
    if (boost) {
      me.used = true;
      const name = abilityName(s, me);
      if (a.pierce) { pierce = true; log(s, `${me.name} uses ${name}: this attack ignores Defense.`); }
      else if (a.coin) {
        const heads = Math.random() < 0.5;
        if (heads) power += a.power;
        log(s, `${me.name} uses ${name} and flips a coin: ${heads ? `Heads! +${a.power} Power for this attack.` : 'Tails — attacks normally.'}`);
      } else { power += a.power; log(s, `${me.name} uses ${name}: +${a.power} Power for this attack.`); }
    }
    const dmg = pierce ? Math.max(0, power) : Math.max(1, power - foe.def);
    log(s, `${me.name} attacks ${foe.name} for ${dmg} damage.`);
    s.atk = { p, q, aSlot: s.players[p].active, tSlot: s.players[q].active, dmg, stage: 'draw', loss: 0, rescue: null };
    resume(s);
  }

  // Walk the attack windows in order; stop whenever a player must answer a prompt.
  function resume(s) {
    const a = s.atk; if (!a) return;
    const P = s.players[a.p], Q = s.players[a.q], att = P.spuds[a.aSlot], tgt = Q.spuds[a.tSlot];
    while (!s.pending && s.phase !== 'over') {
      switch (a.stage) {
        case 'draw':
          a.stage = 'prevent';
          if (kindOf(tgt) === 'draw' && !tgt.used) s.pending = { kind: 'draw', player: a.q };
          break;
        case 'prevent':
          if (att.mashed) { log(s, `${att.name}'s attack fizzles.`); a.stage = 'replaceAtt'; break; }
          if (tgt.shield) {
            a.dmg = Math.max(0, a.dmg - tgt.shield); tgt.shield = 0;
            log(s, `${tgt.name}'s shield absorbs 2 (damage now ${a.dmg}).`);
          }
          a.stage = 'web';
          break;
        case 'web':
          a.stage = 'save';
          if (kindOf(tgt) === 'yam' && tgt.yamTurn !== s.turnNo && a.dmg > 0) s.pending = { kind: 'yam', player: a.q };
          break;
        case 'save':
          a.stage = 'apply';
          if (a.dmg >= tgt.hp && Q.spuds.some((sp, i) => i !== a.tSlot && kindOf(sp) === 'rescue' && !sp.used && !sp.mashed))
            s.pending = { kind: 'rescue', player: a.q };
          break;
        case 'apply':
          a.loss = Math.min(a.dmg, tgt.hp);
          tgt.hp -= a.loss;
          log(s, `${tgt.name} loses ${a.loss} Health (${tgt.hp}/${tgt.max}).`);
          a.stage = 'stun';
          if (tgt.hp === 0) knockOut(s, a.q, a.tSlot);
          else if (a.rescue !== null) {
            const peel = Q.spuds[a.rescue];
            log(s, `${peel.name} swaps in to protect ${tgt.name}.`);
            setActive(s, a.q, a.rescue);
          }
          break;
        case 'stun':
          a.stage = 'replace';
          if (kindOf(att) === 'stun' && !att.used && a.loss > 0 && !tgt.mashed && tgt.stunTurn === null)
            s.pending = { kind: 'stun', player: a.p };
          break;
        case 'replace':
          a.stage = 'dash';
          if (tgt.mashed) s.pending = { kind: 'replace', player: a.q };
          break;
        case 'dash':
          a.stage = 'done';
          if (kindOf(att) === 'dash' && !att.used && !att.mashed && P.active === a.aSlot &&
              living(P).length > 1) s.pending = { kind: 'dash', player: a.p };
          break;
        case 'replaceAtt':
          a.stage = 'done';
          s.pending = { kind: 'replace', player: a.p };
          break;
        case 'done':
          s.atk = null; return;
      }
    }
  }

  function react(s, p, it) {
    const a = s.atk, kind = s.pending.kind, pl = s.players[p];
    s.pending = null;
    if (!it.use) { log(s, `${pl.name} passes.`); return resume(s); }
    if (kind === 'yam') {
      const t = pl.spuds[a.tSlot]; t.yamTurn = s.turnNo;
      a.dmg = Math.max(0, a.dmg - 2);
      log(s, `${t.name} uses Yam Strength: damage reduced to ${a.dmg}.`);
    } else if (kind === 'stun') {
      const me = pl.spuds[a.aSlot], t = s.players[a.q].spuds[a.tSlot];
      me.used = true; t.stunTurn = s.turnNo;
      log(s, `${me.name} uses Thunder Tater: ${t.name} is Stunned for its next turn.`);
    } else if (kind === 'dash') {
      const me = pl.spuds[a.aSlot]; me.used = true;
      log(s, `${me.name} uses Chicken Dash and swaps with ${pl.spuds[it.slot].name}.`);
      setActive(s, p, it.slot);
    } else if (kind === 'draw') {
      const me = pl.spuds[a.tSlot], att = s.players[a.p].spuds[a.aSlot], hit = Math.min(2, att.hp);
      me.used = true; att.hp -= hit;
      log(s, `${me.name} uses ${abilityName(s, me)}: ${att.name} takes ${hit} damage first (${att.hp}/${att.max}).`);
      if (att.hp === 0) knockOut(s, a.p, a.aSlot);
    } else if (kind === 'rescue') {
      const slot = pl.spuds.findIndex((sp, i) => i !== a.tSlot && kindOf(sp) === 'rescue' && !sp.used && !sp.mashed);
      const peel = pl.spuds[slot], t = pl.spuds[a.tSlot];
      peel.used = true; a.rescue = slot; a.dmg = t.hp - 1;
      log(s, `${peel.name} uses ${abilityName(s, peel)}: ${t.name} will survive with 1 Health.`);
    }
    resume(s);
  }

  function knockOut(s, p, slot) {
    const pl = s.players[p], sp = pl.spuds[slot];
    sp.mashed = true; sp.shield = 0; sp.stunTurn = null;
    pl.hearts = Math.max(0, pl.hearts - 2);
    log(s, `${sp.name} is Mashed! ${pl.name} loses 2 Hearts (${pl.hearts} left).`);
    const lost = s.players.map(x => x.hearts === 0 || living(x).length === 0);
    if (lost[0] && lost[1]) end(s, null, 'simultaneous defeat');
    else if (lost[0] || lost[1]) end(s, lost[0] ? 1 : 0, s.players[p].hearts === 0 ? 'out of Hearts' : 'no living Spuds');
  }

  function endTurn(s) {
    const p = s.turn;
    // Stun lasts through the affected controller's next turn, then expires.
    s.players[p].spuds.forEach(sp => { if (sp.stunTurn !== null && sp.stunTurn < s.turnNo) sp.stunTurn = null; });
    // Temporary bonuses and penalties that run out this turn.
    s.players.forEach(pl => pl.spuds.forEach(sp => {
      sp.temp = sp.temp.filter(t => {
        if (t.until > s.turnNo) return true;
        sp.power -= t.power; sp.def -= t.def;
        if (t.hp) { sp.max -= t.hp; if (!sp.mashed) sp.hp = Math.max(1, Math.min(sp.hp, sp.max)); }
        return false;
      });
    }));
    log(s, `${s.players[p].name} ends their turn.`);
    s.turn = other(p); s.turnNo++; s.switched = false; s.attacked = false; s.drawOffer = null;
  }

  function end(s, winner, reason) {
    s.phase = 'over'; s.pending = null; s.atk = null; s.drawOffer = null;
    s.result = { winner, reason };
    log(s, winner === null ? `The match is a draw (${reason}).` : `${s.players[winner].name} wins (${reason})!`);
  }

  // Computer player: returns one legal intent for player p. Simple greedy play, no lookahead.
  function chooseAction(s, p) {
    const pl = s.players[p], opp = s.players[other(p)];
    const ok = it => !check(s, p, it);
    const score = i => pl.spuds[i].hp + pl.spuds[i].power;
    const best = keep => living(pl).filter(keep).sort((a, b) => score(b) - score(a))[0];
    if (s.phase === 'setup') return { type: 'SELECT_ACTIVE', slot: pl.spuds.map((_, i) => i).sort((a, b) => score(b) - score(a))[0] };
    if (s.drawOffer === other(p)) return { type: 'DECLINE_DRAW' };
    const backup = best(i => i !== pl.active);
    if (s.pending) {
      const k = s.pending.kind;
      if (k === 'replace') return { type: 'REPLACE', slot: backup };
      if (k === 'dash') return backup !== undefined && pl.spuds[backup].hp > pl.spuds[pl.active].hp
        ? { type: 'REACT', use: true, slot: backup } : { type: 'REACT', use: false };
      return { type: 'REACT', use: true }; // Yam Strength, Thunder Tater, Quick Draw, Royal Rescue: always worth it
    }
    const me = pl.spuds[pl.active], foe = opp.spuds[opp.active], a = ab(me) || {};
    const use = target => ok({ type: 'ABILITY', target }) && { type: 'ABILITY', target };
    // Get a Stunned or nearly Mashed Spud out of the way.
    if ((me.stunTurn !== null || me.hp <= 2) && backup !== undefined && pl.spuds[backup].hp > me.hp) {
      if (a.kind === 'swap' && use(backup)) return use(backup);
      if (ok({ type: 'SWITCH', slot: backup })) return { type: 'SWITCH', slot: backup };
    }
    if (a.kind === 'heal') {
      const hurt = living(pl).filter(i => pl.spuds[i].max - pl.spuds[i].hp >= Math.min(2, a.amount))
        .sort((x, y) => (pl.spuds[y].max - pl.spuds[y].hp) - (pl.spuds[x].max - pl.spuds[x].hp));
      for (const i of hurt) if (use(i)) return use(i);
    }
    if (a.kind === 'healAll' && ok({ type: 'ABILITY' }) && living(pl).filter(i => pl.spuds[i].hp < pl.spuds[i].max).length >= 2)
      return { type: 'ABILITY' };
    if ((a.kind === 'shield' || a.kind === 'guard') && backup !== undefined && use(backup)) return use(backup);
    if (a.kind === 'weaken' && use(opp.active)) return use(opp.active);
    if (ok({ type: 'ATTACK' })) {
      if (ok({ type: 'ATTACK', boost: true })) {
        const plain = Math.max(1, me.power - foe.def);
        const boosted = a.pierce ? me.power : Math.max(1, me.power + a.power - foe.def);
        // Save the once-per-game boost for a knockout, unless this Spud may not get another turn.
        if ((boosted >= foe.hp && plain < foe.hp) || me.hp <= 3) return { type: 'ATTACK', boost: true };
      }
      return { type: 'ATTACK' };
    }
    if (a.kind === 'drain' && opp.active !== null && use(opp.active)) return use(opp.active);
    return { type: 'END_TURN' };
  }

  // Who has to act next (setup picks, reactions, draw offers, normal turns).
  function toMove(s) {
    if (s.phase === 'setup') return s.players[s.first].active === null ? s.first : other(s.first);
    if (s.pending) return s.pending.player;
    if (s.drawOffer !== null) return other(s.drawOffer);
    return s.turn;
  }

  // Computer skill levels for Spud Adventure. All of them only make legal moves.
  // easy: attacks or ends the turn, never uses abilities or switches on purpose.
  // normal: chooseAction. hard / boss: try every legal move and play the game forward
  // (2 turns / 3 turns) with chooseAction for both sides, then keep the best result.
  function chooseActionLevel(s, p, level) {
    if (level === 'easy') {
      if (s.phase === 'setup' || s.pending || s.drawOffer !== null) {
        const c = chooseAction(s, p);
        return c.type === 'REACT' && s.pending.kind !== 'dash' ? { type: 'REACT', use: false } : c;
      }
      return !check(s, p, { type: 'ATTACK' }) ? { type: 'ATTACK' } : { type: 'END_TURN' };
    }
    if (level !== 'hard' && level !== 'boss') return chooseAction(s, p);
    if (s.phase !== 'play' || s.pending || s.drawOffer !== null) return chooseAction(s, p);
    const turns = level === 'boss' ? 3 : 2, runs = level === 'boss' ? 4 : 2, slots = [0, 1, 2, 3];
    const moves = [{ type: 'ATTACK' }, { type: 'ATTACK', boost: true }, { type: 'END_TURN' }, { type: 'ABILITY' },
      ...slots.map(slot => ({ type: 'SWITCH', slot })), ...slots.map(target => ({ type: 'ABILITY', target }))]
      .filter(m => !check(s, p, m))
      // Never pass up a legal attack: two computers that both prefer to wait would never finish.
      .filter((m, _, all) => m.type !== 'END_TURN' || !all.some(x => x.type === 'ATTACK'));
    const value = t => {
      if (t.phase === 'over') return t.result.winner === p ? 1000 : t.result.winner === null ? 0 : -1000;
      const side = q => t.players[q].hearts * 4 + living(t.players[q]).reduce((n, i) => n + t.players[q].spuds[i].hp, 0);
      return side(p) - side(other(p));
    };
    let best = chooseAction(s, p), bestV = -Infinity;
    for (const m of moves) {
      let v = 0;
      for (let run = 0; run < runs; run++) { // several runs because of coin flips (Mikey's ability)
        const t = JSON.parse(JSON.stringify(s)), stop = t.turnNo + turns;
        act(t, p, m);
        for (let n = 0; n < 300 && t.phase !== 'over' && t.turnNo < stop; n++) { const q = toMove(t); act(t, q, chooseAction(t, q)); }
        v += value(t);
      }
      if (v > bestV) { bestV = v; best = m; }
    }
    return best;
  }

  // Ability names come from the card data; call once with the loaded data (newGame does it too).
  function setData(data) { abilityNames = Object.fromEntries(data.characters.map(c => [c.id, c.ability.name])); }
  const _newGame = newGame;
  const newGameWithNames = (data, ...rest) => { setData(data); return _newGame(data, ...rest); };
  const abilityOf = id => ABILITIES[id] || null;

  const api = { newGame: newGameWithNames, act, check, chooseAction, chooseActionLevel, toMove, ABILITY, ABILITIES, abilityOf, living, FOE_TARGET: [...FOE_TARGET] };
  if (typeof module !== 'undefined') module.exports = api; else root.Spud = api;
})(this);
