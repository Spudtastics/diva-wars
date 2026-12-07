// SPUDTASTICS rules engine — Starter Revision 1.1, with Spuder-Man, Super Yam and Spuddington per the new printed cards. Pure state + intents; no UI.
// Works in the browser (window.Spud) and in Node (require).
(function (root) {
  const ABILITY = {
    MEGA: 'SP01-001', STOMP: 'SP01-003', SLING: 'SP01-004', YAM: 'SP01-010',
    DASH: 'SP01-012', HEAL: 'SP01-016', SHIELD: 'SP01-017', STUN: 'SP01-020',
  };

  function newGame(data, teams, names, first) {
    const byId = Object.fromEntries(data.characters.map(c => [c.id, c]));
    return {
      rulesVersion: data.rulesVersion, dataVersion: data.dataVersion,
      players: teams.map((t, p) => ({
        name: names[p], team: t.name, hearts: data.startingHearts, active: null,
        spuds: t.ids.map(id => {
          const c = byId[id];
          return { id, name: c.name, max: c.stats.health, hp: c.stats.health, power: c.stats.power,
            def: c.stats.defense, used: false, yamTurn: null, shield: 0, stunTurn: null, mashed: false };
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
    if (it.type === 'OFFER_DRAW') return s.phase === 'play' && !s.drawOffer ? null : 'Cannot offer a draw now.';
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
    const me = activeSpud(s, p);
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
        if (it.boost && !((me.id === ABILITY.MEGA || me.id === ABILITY.STOMP) && !me.used)) return 'That ability is not available.';
        return null;
      case 'ABILITY': {
        if (me.used) return 'Ability already used.';
        const t = pl.spuds[it.target];
        if (me.id === ABILITY.SLING)
          return t && !t.mashed && it.target !== pl.active ? null : 'Pick a living Backup.';
        if (me.id === ABILITY.HEAL) {
          if (!t || t.mashed) return 'Mashed Spuds cannot be healed.';
          return t.hp < t.max ? null : `${t.name} is already at full Health.`;
        }
        if (me.id === ABILITY.SHIELD) {
          if (s.attacked) return 'Use Aloha Spirit before attacking.';
          return t && !t.mashed && it.target !== pl.active ? null : 'Pick a living Backup.';
        }
        return 'This ability is not used this way.';
      }
      case 'END_TURN': return null;
    }
    return 'Unknown action.';
  }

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
        pl.active = it.slot; return;
      case 'ABILITY': {
        const me = activeSpud(s, p), t = pl.spuds[it.target];
        me.used = true;
        if (me.id === ABILITY.SLING) {
          log(s, `${me.name} uses Web Spud Sling and swaps with ${t.name}.`);
          pl.active = it.target;
        } else if (me.id === ABILITY.HEAL) {
          const gain = Math.min(2, t.max - t.hp); t.hp += gain;
          log(s, `${me.name} uses Marmalade Mash: ${t.name} heals ${gain} (now ${t.hp}/${t.max}).`);
        } else {
          t.shield = 2;
          log(s, `${me.name} uses Aloha Spirit: ${t.name} gains a 2-damage shield.`);
        }
        return;
      }
      case 'ATTACK': return startAttack(s, p, !!it.boost);
      case 'END_TURN': return endTurn(s);
      case 'REACT': return react(s, p, it);
      case 'REPLACE':
        pl.active = it.slot; s.pending = null;
        log(s, `${pl.name} sends in ${pl.spuds[it.slot].name}.`);
        return resume(s);
    }
  }

  function startAttack(s, p, boost) {
    const q = other(p), me = activeSpud(s, p), foe = activeSpud(s, q);
    s.attacked = true;
    let power = me.power, pierce = false;
    if (boost) {
      me.used = true;
      if (me.id === ABILITY.MEGA) { power += 3; log(s, `${me.name} uses Mega Mash: +3 Power for this attack.`); }
      else { pierce = true; log(s, `${me.name} uses Super Stomp: this attack ignores Defense.`); }
    }
    const dmg = pierce ? power : Math.max(1, power - foe.def);
    log(s, `${me.name} attacks ${foe.name} for ${dmg} damage.`);
    s.atk = { p, q, aSlot: s.players[p].active, tSlot: s.players[q].active, dmg, stage: 'prevent', loss: 0 };
    resume(s);
  }

  // Walk the attack windows in order; stop whenever a player must answer a prompt.
  function resume(s) {
    const a = s.atk; if (!a) return;
    const att = s.players[a.p].spuds[a.aSlot], tgt = s.players[a.q].spuds[a.tSlot];
    while (!s.pending && s.phase !== 'over') {
      switch (a.stage) {
        case 'prevent':
          if (tgt.shield) {
            a.dmg = Math.max(0, a.dmg - tgt.shield); tgt.shield = 0;
            log(s, `${tgt.name}'s shield absorbs 2 (damage now ${a.dmg}).`);
          }
          a.stage = 'web';
          break;
        case 'web':
          a.stage = 'apply';
          if (tgt.id === ABILITY.YAM && tgt.yamTurn !== s.turnNo && a.dmg > 0) s.pending = { kind: 'yam', player: a.q };
          break;
        case 'apply':
          a.loss = Math.min(a.dmg, tgt.hp);
          tgt.hp -= a.loss;
          log(s, `${tgt.name} loses ${a.loss} Health (${tgt.hp}/${tgt.max}).`);
          a.stage = 'stun';
          if (tgt.hp === 0) knockOut(s, a.q, a.tSlot);
          break;
        case 'stun':
          a.stage = 'replace';
          if (att.id === ABILITY.STUN && !att.used && a.loss > 0 && !tgt.mashed && tgt.stunTurn === null)
            s.pending = { kind: 'stun', player: a.p };
          break;
        case 'replace':
          a.stage = 'dash';
          if (tgt.mashed) s.pending = { kind: 'replace', player: a.q };
          break;
        case 'dash':
          a.stage = 'done';
          if (att.id === ABILITY.DASH && !att.used && !att.mashed && s.players[a.p].active === a.aSlot &&
              living(s.players[a.p]).length > 1) s.pending = { kind: 'dash', player: a.p };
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
      pl.active = it.slot;
      log(s, `${me.name} uses Chicken Dash and swaps with ${pl.spuds[it.slot].name}.`);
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
      return { type: 'REACT', use: true }; // Yam Strength, Thunder Tater: always worth it
    }
    const me = pl.spuds[pl.active], foe = opp.spuds[opp.active];
    // Get a Stunned or nearly Mashed Spud out of the way.
    if ((me.stunTurn !== null || me.hp <= 2) && backup !== undefined && pl.spuds[backup].hp > me.hp) {
      if (me.id === ABILITY.SLING && ok({ type: 'ABILITY', target: backup })) return { type: 'ABILITY', target: backup };
      if (ok({ type: 'SWITCH', slot: backup })) return { type: 'SWITCH', slot: backup };
    }
    if (me.id === ABILITY.HEAL) {
      const hurt = living(pl).filter(i => pl.spuds[i].max - pl.spuds[i].hp >= 2)
        .sort((a, b) => (pl.spuds[b].max - pl.spuds[b].hp) - (pl.spuds[a].max - pl.spuds[a].hp))[0];
      if (hurt !== undefined && ok({ type: 'ABILITY', target: hurt })) return { type: 'ABILITY', target: hurt };
    }
    if (me.id === ABILITY.SHIELD && backup !== undefined && ok({ type: 'ABILITY', target: backup })) return { type: 'ABILITY', target: backup };
    if (ok({ type: 'ATTACK' })) {
      if (ok({ type: 'ATTACK', boost: true })) {
        const plain = Math.max(1, me.power - foe.def);
        const boosted = me.id === ABILITY.MEGA ? Math.max(1, me.power + 3 - foe.def) : me.power;
        // Save the once-per-game boost for a knockout, unless this Spud may not get another turn.
        if ((boosted >= foe.hp && plain < foe.hp) || me.hp <= 3) return { type: 'ATTACK', boost: true };
      }
      return { type: 'ATTACK' };
    }
    return { type: 'END_TURN' };
  }

  const api = { newGame, act, check, chooseAction, ABILITY, living };
  if (typeof module !== 'undefined') module.exports = api; else root.Spud = api;
})(this);
