"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ASSET, ENEMIES, IDLE_FRAMES, MAPS, NPCS, OCCLUDERS, TITLE_BLURB, WALK_FRAMES, WATERS, type Facing, type NpcId } from "./content";
import {
  applyDialogueResult,
  buyRamuan,
  clearSave,
  collectPickup,
  createInitialState,
  dialogueFor,
  drinkWell,
  loadState,
  nearestActor,
  questText,
  recoverFromLoss,
  resolveAnswer,
  saveState,
  startBattle,
  travel,
  tryMove,
  drinkRamuan,
  visibleActors,
  type BattleState,
  type GameState,
} from "./engine";
import "./suryakerta.css";

type Mode = "title" | "explore" | "dialogue" | "shop" | "battle" | "ending";

const SPEED = 0.22;

function worldBox(stageW: number, stageH: number) {
  const aspect = 16 / 9;
  if (stageH > stageW) {
    const h = stageH * 1.24;
    return { w: h * aspect, h };
  }
  const w = Math.max(stageW * 1.32, stageH * aspect * 1.18);
  return { w, h: w / aspect };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export default function SuryakertaGame() {
  const [mode, setMode] = useState<Mode>("title");
  const [state, setState] = useState<GameState>(() => createInitialState());
  const [hasSave, setHasSave] = useState(false);
  const [lines, setLines] = useState<ReturnType<typeof dialogueFor>>([]);
  const [lineIndex, setLineIndex] = useState(0);
  const [talkNpc, setTalkNpc] = useState<NpcId | null>(null);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [flash, setFlash] = useState(false);
  const [heroAnim, setHeroAnim] = useState<"idle" | "lunge" | "hit">("idle");
  const [foeAnim, setFoeAnim] = useState<"idle" | "hit">("idle");
  const [toast, setToast] = useState<string | null>(null);
  const [armedMaha, setArmedMaha] = useState(false);
  const [stage, setStage] = useState({ w: 390, h: 700 });
  const keys = useRef<Record<string, boolean>>({});
  const stick = useRef({ x: 0, y: 0 });
  const stateRef = useRef(state);
  const modeRef = useRef(mode);
  const challengeCursor = useRef(0);
  const stickEl = useRef<HTMLDivElement | null>(null);
  const knobEl = useRef<HTMLDivElement | null>(null);
  const talkNpcRef = useRef(talkNpc);
  const linesRef = useRef(lines);
  const lineIndexRef = useRef(lineIndex);
  const armedMahaRef = useRef(armedMaha);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);
  const camRef = useRef({ x: 0, y: 0 });
  const stageSize = useRef({ w: 390, h: 700 });
  const walkClock = useRef(0);
  const movingRef = useRef(false);

  stateRef.current = state;
  modeRef.current = mode;
  talkNpcRef.current = talkNpc;
  linesRef.current = lines;
  lineIndexRef.current = lineIndex;
  armedMahaRef.current = armedMaha;

  useEffect(() => {
    setHasSave(Boolean(loadState()));
  }, []);

  useEffect(() => {
    if (mode === "title") return;
    saveState(state);
  }, [state, mode]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      keys.current[event.key.toLowerCase()] = true;
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        interact();
      }
    };
    const up = (event: KeyboardEvent) => {
      keys.current[event.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
    // interact is stable enough via refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (modeRef.current === "explore") {
        let dx = stick.current.x;
        let dy = stick.current.y;
        if (keys.current.arrowleft || keys.current.a) dx -= 1;
        if (keys.current.arrowright || keys.current.d) dx += 1;
        if (keys.current.arrowup || keys.current.w) dy -= 1;
        if (keys.current.arrowdown || keys.current.s) dy += 1;
        const mag = Math.hypot(dx, dy);
        movingRef.current = mag > 0.15;
        if (mag > 0.15) {
          const nx = dx / mag;
          const ny = dy / mag;
          const facing: Facing = Math.abs(nx) > Math.abs(ny) ? (nx < 0 ? "left" : "right") : ny < 0 ? "up" : "down";
          walkClock.current += dt;
          setState((prev) => {
            const moved = tryMove(prev.map, prev.x, prev.y, prev.x + nx * SPEED * dt, prev.y + ny * SPEED * dt);
            return { ...prev, x: moved.x, y: moved.y, facing };
          });
        } else {
          walkClock.current = 0;
        }
        const hero = heroImgRef.current;
        if (hero) {
          const facing = stateRef.current.facing;
          if (movingRef.current) {
            const frames = WALK_FRAMES[facing];
            hero.src = frames[Math.floor(walkClock.current / 0.12) % frames.length];
          } else {
            hero.src = IDLE_FRAMES[facing];
          }
          hero.style.transform = facing === "left" ? "scaleX(-1)" : "";
        }
        const world = worldRef.current;
        const stage = stageSize.current;
        if (world) {
          const box = worldBox(stage.w, stage.h);
          const targetX = clamp(stateRef.current.x * box.w - stage.w / 2, 0, Math.max(0, box.w - stage.w));
          const targetY = clamp(stateRef.current.y * box.h - stage.h / 2, 0, Math.max(0, box.h - stage.h));
          camRef.current.x += (targetX - camRef.current.x) * Math.min(1, dt * 6);
          camRef.current.y += (targetY - camRef.current.y) * Math.min(1, dt * 6);
          world.style.width = `${box.w}px`;
          world.style.height = `${box.h}px`;
          world.style.transform = `translate(${-camRef.current.x}px, ${-camRef.current.y}px)`;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const begin = (fresh: boolean) => {
    const saved = fresh ? null : loadState();
    const next = saved ?? createInitialState();
    if (fresh) clearSave();
    setState(next);
    setMode(next.quest >= 4 ? "ending" : "explore");
    setHasSave(true);
  };

  const openDialogue = (npcId: NpcId) => {
    setTalkNpc(npcId);
    setLines(dialogueFor(stateRef.current, npcId));
    setLineIndex(0);
    setMode("dialogue");
  };

  const finishDialogue = () => {
    const npc = talkNpcRef.current;
    if (!npc) {
      setMode("explore");
      return;
    }
    const next = applyDialogueResult(stateRef.current, npc);
    setState(next);
    if (npc === "ratmi") {
      setMode("shop");
      return;
    }
    if (next.quest >= 4) {
      setMode("ending");
      return;
    }
    setMode("explore");
  };

  const interact = useCallback(() => {
    if (modeRef.current === "dialogue") {
      if (lineIndexRef.current + 1 < linesRef.current.length) {
        setLineIndex(lineIndexRef.current + 1);
        return;
      }
      finishDialogue();
      return;
    }
    if (modeRef.current !== "explore") return;
    const actor = nearestActor(stateRef.current);
    if (!actor) return;
    if (actor.kind === "npc") {
      openDialogue(actor.id as NpcId);
      return;
    }
    if (actor.kind === "well") {
      setState((prev) => drinkWell(prev));
      setToast("Sumur desa memulihkan tenagamu.");
      return;
    }
    if (actor.kind === "pickup") {
      setState((prev) => collectPickup(prev, actor.id));
      setToast(actor.id === "chest" ? "Peti terbuka. Kamu mendapat 20 keping." : "Bunga emas masuk ke bekalmu.");
      return;
    }
    if (actor.kind === "exit") {
      setState((prev) => travel(prev, actor.id));
      return;
    }
    if (actor.kind === "enemy" && actor.enemyId) {
      const nextBattle = startBattle(stateRef.current, actor.enemyId, challengeCursor.current);
      challengeCursor.current += 1;
      setBattle(nextBattle);
      setArmedMaha(false);
      setMode("battle");
    }
    // finishDialogue closes over latest lines via state updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines.length, talkNpc]);

  const answer = (choice: number, mahapukul: boolean) => {
    if (!battle || battle.over) return;
    const result = resolveAnswer(battle, stateRef.current, choice, mahapukul || armedMahaRef.current);
    setArmedMaha(false);
    setBattle(result.battle);
    setState(result.state);
    const correct = choice === battle.challenge.answer;
    setFlash(true);
    setHeroAnim(correct ? "lunge" : "hit");
    setFoeAnim(correct ? "hit" : "idle");
    window.setTimeout(() => {
      setFlash(false);
      setHeroAnim("idle");
      setFoeAnim("idle");
    }, 380);
  };

  const leaveBattle = () => {
    if (!battle) return;
    if (battle.over === "lose") setState((prev) => recoverFromLoss(prev));
    setBattle(null);
    setMode("explore");
  };

  const onStick = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = stickEl.current;
    const knob = knobEl.current;
    if (!el || !knob) return;
    el.setPointerCapture(event.pointerId);
    const move = (ev: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = ev.clientX - cx;
      let dy = ev.clientY - cy;
      const max = 36;
      const mag = Math.hypot(dx, dy) || 1;
      if (mag > max) {
        dx = (dx / mag) * max;
        dy = (dy / mag) * max;
      }
      stick.current = { x: dx / max, y: dy / max };
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const end = () => {
      stick.current = { x: 0, y: 0 };
      knob.style.transform = "translate(0, 0)";
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    move(event.nativeEvent);
  };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const next = { w: stage.clientWidth, h: stage.clientHeight };
      stageSize.current = next;
      setStage(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [mode]);

  const near = mode === "explore" ? nearestActor(state) : null;
  const map = MAPS[state.map];
  const box = worldBox(stage.w, stage.h);
  return (
    <div className="sk-root game-fullscreen">
      {mode === "title" && (
        <section className="sk-title">
          <picture>
            <source media="(max-width: 719px)" srcSet={`${ASSET}/title-portrait.webp`} />
            <img
              className="sk-title-art"
              src={`${ASSET}/title-wide.webp`}
              alt="Arga berjalan menuju Desa Suryakerta"
            />
          </picture>
          <div className="sk-title-shade" />
          <div className="sk-title-copy">
            <p className="sk-kicker">Bab pertama</p>
            <h1 className="sk-logo">
              Pendekar
              <span>Suryakerta</span>
            </h1>
            <p className="sk-blurb">{TITLE_BLURB}</p>
            <div className="sk-actions">
              <button type="button" className="sk-btn" onClick={() => begin(true)}>
                Mulai petualangan
              </button>
              {hasSave && (
                <button type="button" className="sk-btn sk-btn-ghost" onClick={() => begin(false)}>
                  Lanjutkan
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {mode !== "title" && mode !== "battle" && (
        <div className="sk-stage" ref={stageRef}>
          <div className="sk-world" ref={worldRef} style={{ width: box.w, height: box.h }}>
            <img className="sk-map" src={map.image} alt={map.name} />
            <div className="sk-grade" />
            {WATERS.filter((water) => water.map === state.map).map((water, index) => (
              <div
                key={`air-${index}`}
                className="sk-water"
                style={{
                  left: `${water.x * 100}%`,
                  top: `${water.y * 100}%`,
                  width: `${water.w * 100}%`,
                  height: `${water.h * 100}%`,
                }}
              />
            ))}
            {OCCLUDERS.filter((item) => item.map === state.map).map((item) => (
              item.sprite ? (
                <img
                  key={item.id}
                  className={`sk-prop ${item.sway ? "sk-sway" : ""}`}
                  src={item.sprite}
                  alt=""
                  style={{
                    left: `${(item.x + item.w / 2) * 100}%`,
                    top: `${item.base * 100}%`,
                    width: `${item.w * 100}%`,
                    zIndex: Math.round(item.base * 1000),
                  }}
                />
              ) : (
                <div
                  key={item.id}
                  className="sk-occluder"
                  style={{
                    left: `${item.x * 100}%`,
                    top: `${item.y * 100}%`,
                    width: `${item.w * 100}%`,
                    height: `${item.h * 100}%`,
                    zIndex: Math.round(item.base * 1000),
                    backgroundImage: `url(${map.image})`,
                    backgroundSize: `${box.w}px ${box.h}px`,
                    backgroundPosition: `${-item.x * box.w}px ${-item.y * box.h}px`,
                  }}
                />
              )
            ))}
            {visibleActors(state).map((actor) => (
              <div
                key={actor.id}
                className={`sk-actor ${actor.kind === "enemy" ? "sk-actor-enemy" : ""} ${actor.kind === "pickup" ? "sk-actor-prop" : ""} ${actor.kind === "npc" || actor.kind === "enemy" ? "sk-live" : ""}`}
                style={{ left: `${actor.x * 100}%`, top: `${actor.y * 100}%`, zIndex: Math.round(actor.y * 1000), animationDelay: `${(actor.x * 1.7) % 1.4}s` }}
              >
                <i className="sk-shadow" />
                {actor.sprite ? <img src={actor.sprite} alt="" /> : null}
                {actor.kind !== "pickup" && <span className="sk-name">{actor.label}</span>}
              </div>
            ))}
            <div
              className="sk-actor sk-actor-player sk-live"
              style={{ left: `${state.x * 100}%`, top: `${state.y * 100}%`, zIndex: Math.round(state.y * 1000) + 1 }}
            >
              <i className="sk-shadow" />
              <img ref={heroImgRef} src={IDLE_FRAMES[state.facing]} alt="Arga" />
            </div>
            <div className="sk-motes" aria-hidden>
              <i /><i /><i /><i /><i /><i />
            </div>
          </div>
        </div>
      )}

      {mode !== "title" && mode !== "battle" && (
        <>
          <div className="sk-hud">
            <div className="sk-chip">
              <div>{map.name}</div>
              <div>Tenaga {state.hp}/{state.maxHp}</div>
              <div className="sk-hp" aria-hidden>
                <i style={{ width: `${Math.round((state.hp / state.maxHp) * 100)}%` }} />
              </div>
              <div>{state.keping} keping · {state.ramuan} ramuan</div>
            </div>
            <div className="sk-chip">{questText(state)}</div>
          </div>
          {near && mode === "explore" && <div className="sk-hint">Dekati {near.label}. Tekan Aksi.</div>}
          {toast && <div className="sk-hint">{toast}</div>}
          {mode === "explore" && (
            <div className="sk-controls">
              <div className="sk-stick" ref={stickEl} onPointerDown={onStick} aria-label="Tongkat gerak">
                <div className="sk-knob" ref={knobEl} />
              </div>
              <button type="button" className="sk-action" onClick={interact}>
                Aksi
              </button>
            </div>
          )}
        </>
      )}

      {mode === "dialogue" && lines[lineIndex] && (
        <div className="sk-overlay">
          <div className="sk-dialog" role="dialog" aria-label="Percakapan">
            <img src={lines[lineIndex].portrait} alt="" />
            <div>
              <h2>{lines[lineIndex].speaker}</h2>
              <p>{lines[lineIndex].text}</p>
              <div className="sk-dialog-actions">
                <button type="button" className="sk-btn" onClick={interact}>
                  {lineIndex + 1 < lines.length ? "Lanjut" : "Selesai"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === "shop" && (
        <div className="sk-overlay">
          <div className="sk-dialog" role="dialog" aria-label="Warung Bu Ratmi">
            <img src={NPCS.ratmi.sprite} alt="" />
            <div>
              <h2>Warung Bu Ratmi</h2>
              <p>Ramuan 12 keping. Kepingmu sekarang {state.keping}.</p>
              <div className="sk-dialog-actions">
                <button
                  type="button"
                  className="sk-btn"
                  onClick={() => {
                    const bought = buyRamuan(state);
                    if (!bought) {
                      setToast("Kepingmu belum cukup.");
                      return;
                    }
                    setState(bought);
                    setToast("Ramuan masuk ke bekal.");
                  }}
                >
                  Beli ramuan
                </button>
                <button type="button" className="sk-btn sk-btn-ghost" onClick={() => setMode("explore")}>
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === "battle" && battle && (
        <div className="sk-battle">
          <img className="sk-battle-bg" src={`${ASSET}/battle-bg.webp`} alt="" />
          <div className={`sk-fighter sk-fighter-hero ${heroAnim === "lunge" ? "is-lunge" : ""} ${heroAnim === "hit" ? "is-hit" : ""}`}>
            <img src={`${ASSET}/arga-battle.webp`} alt="Arga" />
          </div>
          <div className={`sk-fighter sk-fighter-foe ${foeAnim === "hit" ? "is-hit" : ""}`}>
            <img src={ENEMIES[battle.enemyId].sprite} alt={ENEMIES[battle.enemyId].name} />
          </div>
          <div className={`sk-flash ${flash ? "on" : ""}`} />
          <div className="sk-battle-ui">
            <div className="sk-bars">
              <div>
                Arga {battle.playerHp}/{state.maxHp}
                <div className="sk-hp"><i style={{ width: `${Math.round((battle.playerHp / state.maxHp) * 100)}%` }} /></div>
              </div>
              <div>
                {ENEMIES[battle.enemyId].name} {battle.enemyHp}/{battle.enemyMax}
                <div className="sk-hp"><i style={{ width: `${Math.round((battle.enemyHp / battle.enemyMax) * 100)}%` }} /></div>
              </div>
            </div>
            {!battle.over && (
              <>
                <p className="sk-prompt">{battle.challenge.prompt}</p>
                <div className="sk-options">
                  {battle.challenge.options.map((option, index) => (
                    <button key={option} type="button" className="sk-option" onClick={() => answer(index, false)}>
                      {option}
                    </button>
                  ))}
                </div>
              </>
            )}
            <p className="sk-log">{battle.log}</p>
            <div className="sk-battle-tools">
              {!battle.over && state.mahapukul && !battle.usedMahapukul && (
                <button type="button" className="sk-btn" onClick={() => setArmedMaha(true)}>
                  {armedMaha ? "Mahapukul siap" : "Siapkan Mahapukul"}
                </button>
              )}
              {!battle.over && (
                <button
                  type="button"
                  className="sk-btn sk-btn-ghost"
                  onClick={() => {
                    const used = drinkRamuan({ ...state, hp: battle.playerHp });
                    if (!used) {
                      setToast("Ramuan tidak bisa dipakai sekarang.");
                      return;
                    }
                    setState(used);
                    setBattle({ ...battle, playerHp: used.hp, log: "Kamu meminum ramuan. Tenagamu pulih." });
                  }}
                >
                  Minum ramuan
                </button>
              )}
              {!battle.over && !ENEMIES[battle.enemyId].boss && (
                <button type="button" className="sk-btn sk-btn-ghost" onClick={leaveBattle}>
                  Mundur
                </button>
              )}
              {battle.over && (
                <button type="button" className="sk-btn" onClick={leaveBattle}>
                  {battle.over === "win" ? "Lanjut menjelajah" : "Kembali ke desa"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {mode === "ending" && (
        <div className="sk-end">
          <div className="sk-end-card">
            <img src={`${ASSET}/arga-front.webp`} alt="Arga" style={{ width: 140, height: "auto" }} />
            <h2>Desa kembali tenang</h2>
            <p>Raja Korog sudah kalah. Ki Jaka dan warga Suryakerta berterima kasih. Perjalanan ke Gunung Karang menyusul di bab berikutnya.</p>
            <div className="sk-actions">
              <button type="button" className="sk-btn" onClick={() => setMode("explore")}>
                Jelajahi lagi
              </button>
              <button
                type="button"
                className="sk-btn sk-btn-ghost"
                onClick={() => {
                  clearSave();
                  setState(createInitialState());
                  setMode("title");
                  setHasSave(false);
                }}
              >
                Mulai dari awal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
