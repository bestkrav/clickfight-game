import crypto from 'crypto';

const TEAM_NAMES_HE = {
  click: 'קליק',
  fight: 'פייט',
};

export class GameManager {
  constructor() {
    this.resetSession();
  }

  resetSession() {
    // callerId -> 'click' | 'fight'
    this.callers = new Map();
    this.teams = {
      click: new Set(),
      fight: new Set(),
    };
    // Per-team active round votes: callerId -> 1 | 2
    this.roundVotes = {
      click: new Map(),
      fight: new Map(),
    };
    this.roundCounter = {
      click: 1,
      fight: 1,
    };
    // Independent per-team progress / voting window metadata
    this.teamState = {
      click: { sceneIndex: 0, votingOpen: false },
      fight: { sceneIndex: 0, votingOpen: false },
    };
    // Active Yemot HaMashiach call sessions: callKey (ApiCallId || ApiPhone) -> { step, phone, team, lastVoteKey }
    this.yemotSessions = new Map();
    this.recentEvents = [];
    this.lastTieTeam = 'fight';
  }

  _pushEvent(type, message, meta = {}) {
    const evt = {
      id: crypto.randomBytes(4).toString('hex'),
      type,
      message,
      meta,
      timestamp: new Date().toISOString(),
    };
    this.recentEvents.unshift(evt);
    if (this.recentEvents.length > 30) {
      this.recentEvents.pop();
    }
    return evt;
  }

  getLobbySnapshot() {
    const click = this.teams.click.size;
    const fight = this.teams.fight.size;
    return {
      click,
      fight,
      total: click + fight,
    };
  }

  getTeamVoteStats(team) {
    const voteMap = this.roundVotes[team];
    let choice1 = 0;
    let choice2 = 0;
    for (const v of voteMap.values()) {
      if (v === 1) choice1++;
      else if (v === 2) choice2++;
    }
    const total = choice1 + choice2;
    const pct1 = total === 0 ? 50 : Math.round((choice1 / total) * 100);
    const pct2 = total === 0 ? 50 : 100 - pct1;
    return {
      choice1,
      choice2,
      total,
      pct1,
      pct2,
      round: this.roundCounter[team],
      votingOpen: this.teamState[team].votingOpen,
      sceneIndex: this.teamState[team].sceneIndex,
    };
  }

  getVotesSnapshot() {
    return {
      click: this.getTeamVoteStats('click'),
      fight: this.getTeamVoteStats('fight'),
    };
  }

  getFullState() {
    return {
      lobby: this.getLobbySnapshot(),
      votes: this.getVotesSnapshot(),
      recentEvents: this.recentEvents,
    };
  }

  getCallerTeam(callerId) {
    const key = String(callerId || '').trim();
    return this.callers.get(key) || null;
  }

  /**
   * Auto-balances caller into the smaller team.
   */
  joinCaller(rawCallerId) {
    const callerId = String(rawCallerId || `caller-${crypto.randomBytes(3).toString('hex')}`).trim();
    if (this.callers.has(callerId)) {
      const existingTeam = this.callers.get(callerId);
      return {
        callerId,
        team: existingTeam,
        teamNameHe: TEAM_NAMES_HE[existingTeam],
        alreadyJoined: true,
        lobby: this.getLobbySnapshot(),
        event: null,
      };
    }

    const clickCount = this.teams.click.size;
    const fightCount = this.teams.fight.size;

    let assignedTeam;
    if (clickCount < fightCount) {
      assignedTeam = 'click';
    } else if (fightCount < clickCount) {
      assignedTeam = 'fight';
    } else {
      assignedTeam = this.lastTieTeam === 'fight' ? 'click' : 'fight';
      this.lastTieTeam = assignedTeam;
    }

    this.callers.set(callerId, assignedTeam);
    this.teams[assignedTeam].add(callerId);

    const event = this._pushEvent(
      'join',
      `משתתף חדש (${callerId}) שובץ ל${TEAM_NAMES_HE[assignedTeam]}`,
      { callerId, team: assignedTeam }
    );

    return {
      callerId,
      team: assignedTeam,
      teamNameHe: TEAM_NAMES_HE[assignedTeam],
      alreadyJoined: false,
      lobby: this.getLobbySnapshot(),
      event,
    };
  }

  /**
   * Explicitly assigns (or switches) a caller into 'click' or 'fight' (e.g., Yemot DTMF 1=Click, 2=Fight).
   */
  joinSpecificTeam(rawCallerId, team) {
    if (team !== 'click' && team !== 'fight') {
      return { error: 'Invalid team (must be click or fight)' };
    }
    const callerId = String(rawCallerId || `caller-${crypto.randomBytes(3).toString('hex')}`).trim();
    const prevTeam = this.callers.get(callerId);

    if (prevTeam && prevTeam !== team) {
      this.teams[prevTeam].delete(callerId);
      this.roundVotes[prevTeam].delete(callerId);
    }

    const alreadyInTeam = prevTeam === team;
    this.callers.set(callerId, team);
    this.teams[team].add(callerId);

    const event = alreadyInTeam
      ? null
      : this._pushEvent(
          'join',
          `משתתף (${callerId}) הצטרף לקבוצת ${TEAM_NAMES_HE[team]}`,
          { callerId, team }
        );

    return {
      ok: true,
      callerId,
      team,
      teamNameHe: TEAM_NAMES_HE[team],
      alreadyJoined: alreadyInTeam,
      lobby: this.getLobbySnapshot(),
      votes: this.getVotesSnapshot(),
      event,
    };
  }

  /**
   * Removes caller on hangup so active lobby counters reflect connected callers cleanly.
   */
  removeCaller(rawCallerId, callId = null) {
    const callerId = String(rawCallerId || '').trim();
    if (callId) {
      this.yemotSessions.delete(String(callId));
    }
    if (callerId) {
      this.yemotSessions.delete(callerId);
    }

    const existingTeam = callerId ? this.callers.get(callerId) : null;
    if (!existingTeam) {
      return { removed: false, lobby: this.getLobbySnapshot(), event: null };
    }

    this.callers.delete(callerId);
    this.teams[existingTeam].delete(callerId);

    const event = this._pushEvent(
      'hangup',
      `משתתף (${callerId}) התנתק מקבוצת ${TEAM_NAMES_HE[existingTeam]}`,
      { callerId, team: existingTeam }
    );

    return {
      removed: true,
      callerId,
      team: existingTeam,
      teamNameHe: TEAM_NAMES_HE[existingTeam],
      lobby: this.getLobbySnapshot(),
      event,
    };
  }

  recordVote({ callerId: rawCallerId, choice: rawChoice, forceTeam = null }) {
    const choice = Number(rawChoice);
    if (choice !== 1 && choice !== 2) {
      return { error: 'Choice must be 1 or 2' };
    }

    const callerId = String(rawCallerId || `sim-${crypto.randomBytes(4).toString('hex')}`).trim();
    let team = forceTeam === 'click' || forceTeam === 'fight' ? forceTeam : null;
    let joinedNow = false;

    if (!team) {
      if (this.callers.has(callerId)) {
        team = this.callers.get(callerId);
      } else {
        const joined = this.joinCaller(callerId);
        team = joined.team;
        joinedNow = true;
      }
    }

    this.roundVotes[team].set(callerId, choice);

    const event = this._pushEvent(
      'vote',
      `הצבעה ל${TEAM_NAMES_HE[team]}: אפשרות ${choice} (${callerId})`,
      { callerId, team, choice }
    );

    return {
      ok: true,
      callerId,
      team,
      teamNameHe: TEAM_NAMES_HE[team],
      choice,
      joinedNow,
      lobby: this.getLobbySnapshot(),
      votes: this.getVotesSnapshot(),
      event,
    };
  }

  resetTeamVotes(team, sceneIndex = null) {
    if (team !== 'click' && team !== 'fight') return null;
    this.roundVotes[team].clear();
    this.roundCounter[team] += 1;
    if (typeof sceneIndex === 'number') {
      this.teamState[team].sceneIndex = sceneIndex;
    }
    this.teamState[team].votingOpen = true;
    this._pushEvent('round_reset', `פתיחת הצבעה ל${TEAM_NAMES_HE[team]} (סבב ${this.roundCounter[team]})`, {
      team,
      sceneIndex: this.teamState[team].sceneIndex,
    });
    return this.getVotesSnapshot();
  }

  closeTeamVoting(team) {
    if (team !== 'click' && team !== 'fight') return null;
    this.teamState[team].votingOpen = false;
    return this.getVotesSnapshot();
  }
}
