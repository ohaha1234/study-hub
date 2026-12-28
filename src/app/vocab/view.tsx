"use client";
import pack from "../../../data/culture-packs.json";
import { sceneContent } from "@/lib/learning/culture";
import Photo from "../photo";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { Layers, Volume2, Undo2 } from "lucide-react";
import { usePlayer } from "../player";
import { Modal, report, toast } from "../ui";
import {
  add,
  grades,
  type Attempt,
  type Library,
  type Progress,
} from "@/lib/learning/model";
import { queue, submit, undo, day, stats } from "@/lib/learning/queue";
import { previewIntervals, DAY } from "@/lib/learning/fsrs";
import { backup, inspect, valid } from "@/lib/learning/backup";
import { read, write, timezone, zone, key } from "@/lib/storage/learning";

function useLibrary() {
  const [db, set] = useState<Library>(),
    [now, tick] = useState(new Date()),
    [error, fail] = useState(false);
  useEffect(() => {
    function refresh() {
      try {
        zone();
        set(read());
        tick(new Date());
        fail(false);
      } catch {
        fail(true);
      }
    }
    refresh();
    const events = ["refresh-data", "storage", "focus"];
    events.forEach((e) => window.addEventListener(e, refresh));
    const timer = setInterval(() => tick(new Date()), 15000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, refresh));
      clearInterval(timer);
    };
  }, []);
  return { db, now, error };
}
function Loading({ error }: { error: boolean }) {
  return error ? (
    <button onClick={() => location.reload()}>
      学习库不可用，检查本地存储后重试
    </button>
  ) : (
    <small>正在读取本机进度…</small>
  );
}
export function ReviewSummary() {
  const { db, now, error } = useLibrary();
  if (!db) return <Loading error={error} />;
  return (
    <Link className="overview" href="/vocab/?start=1">
      <span>
        今日待复习 <b>{queue(db, now, zone()).items.length}</b>{" "}
        项　·　已收藏词条 <b>{db.contents.length}</b> 个
      </span>
      <span aria-hidden>›</span>
    </Link>
  );
}
function Summary({ db, now }: { db: Library; now: Date }) {
  const q = queue(db, now, zone()),
    n = q.items.length;
  return (
    <>
      <small className="flex gap-2 items-center">
        <Layers />
        今日复习 · 已用 {q.today.length} / {q.budget}
      </small>
      <div>
        <strong>{n}</strong> 题{" "}
        {n > 0 && <small> · 约 {Math.ceil(n / 3)} 分钟</small>}
      </div>
      {q.dueCount > 0 && (
        <small>
          到期 {q.dueCount} 条
          {q.backlog > 0 && " · 仍有 " + q.backlog + " 条到期待后续处理"}
        </small>
      )}
      {!n && q.next && (
        <small>下次复习 {new Date(q.next).toLocaleString()}</small>
      )}
    </>
  );
}
// Resolve V6 fields at display time without changing saved progress or backup identity.
const scenes = new Map(
  [pack, ...pack.episodes].flatMap((p) =>
    p.cards.map((row) => {
      const c = sceneContent(p.title, row);
      return [c.id, c.culture] as const;
    }),
  ),
);
function Practice({
  db,
  p,
  sessionId,
}: {
  db: Library;
  p: Progress;
  sessionId: string;
}) {
  const card = db.cards.find((c) => c.id === p.cardId)!,
    saved = db.contents.find((x) => x.id === card.contentId)!,
    c = saved.culture
      ? { ...saved, culture: { ...scenes.get(saved.id), ...saved.culture } }
      : saved,
    promptText = c.culture?.test || (c.mined ? c.word : c.example || c.word),
    listen = card.direction === "listening",
    player = usePlayer();
  const [input, type] = useState(""),
    [hint, hintAt] = useState(""),
    [reveal, revealed] = useState(""),
    [forgot, forget] = useState(false),
    [oral, say] = useState(false),
    [error, fail] = useState("");
  const [eventId] = useState(() => crypto.randomUUID()),
    lock = useRef(false);
  const [heard, markHeard] = useState(false);
  const assisted =
    !!hint ||
    (!input.trim() && !oral && !forgot) ||
    (listen && !heard && !forgot);
  const intervals = previewIntervals(p, new Date(), db.policy);
  function commit(rating: Attempt["rating"]) {
    if (lock.current) return;
    lock.current = true;
    try {
      const now = new Date(),
        tz = timezone();
      const a: Attempt = {
        eventId,
        sessionId,
        cardId: p.cardId,
        timestamp: now.toISOString(),
        localDate: day(now, 0, tz),
        timezone: tz,
        usedHint: !!hint,
        userResponse:
          input.trim() ||
          (forgot
            ? "忘记"
            : oral
              ? "口述自评"
              : rating === "none"
                ? "跳过"
                : "仅看答案"),
        firstTryOutcome:
          rating === "none"
            ? "skipped"
            : assisted
              ? "assisted"
              : rating === "again"
                ? "independent_wrong"
                : "independent_correct",
        rating,
        undone: false,
        hintAt: hint || undefined,
        revealedAt: reveal || undefined,
      };
      write(submit(db, a), db);
    } catch {
      lock.current = false;
      fail("未保存，请检查空间或其他页面的进度后重试");
    }
  }
  function show(missed = false) {
    forget(missed);
    revealed(new Date().toISOString());
  }
  return (
    <section className="panel review space-y-4">
      <header>
        <small>
          {listen
            ? "听音辨义 · 系统朗读"
            : c.culture
              ? "换场景 · 判断言外之意及语气"
              : "看词释义"}{" "}
          · {p.state === "new" ? "初学" : "复习"} · 自评
        </small>
        {!reveal && <button onClick={() => commit("none")}>跳过</button>}
      </header>
      <div className="text-center space-y-3">
        {((!listen && !c.culture) || reveal) && <h1>{c.word}</h1>}
        <button
          className="action"
          onClick={() =>
            player.speak(listen && !reveal ? c.word : promptText, () =>
              markHeard(true),
            )
          }
        >
          <Volume2 />
          {listen && !reveal ? "播放单词" : c.culture ? "朗读新句" : "朗读原句"}
        </button>
        {(!listen || reveal) && (
          <p className="text-lg">{c.culture?.test || c.example}</p>
        )}
      </div>
      {!reveal ? (
        <>
          <input
            aria-label="回想含义"
            placeholder="写下含义，或先在心里回答"
            autoComplete="off"
            spellCheck={false}
            autoCorrect="off"
            value={input}
            onChange={(e) => type(e.target.value)}
          />
          {hint ? (
            <p>提示 · {c.meaning.split("·").at(-1)?.trim().slice(0, 12)}…</p>
          ) : (
            <header>
              <button onClick={() => hintAt(new Date().toISOString())}>
                提示一下（记为辅助）
              </button>
              <button aria-pressed={oral} onClick={() => say(!oral)}>
                {oral ? "✓ 已回想" : "我已在心里作答"}
              </button>
            </header>
          )}
          <header>
            <button onClick={() => show(true)}>想不起来</button>
            <button className="primary" onClick={() => show()}>
              显示答案
            </button>
          </header>
          <small>直接看答案记为辅助。听不到可跳过，不改变排期。</small>
        </>
      ) : (
        <>
          <div className="space-y-2">
            <small>{c.phonetic}</small>
            {c.culture ? (
              <>
                <h3>{c.culture.key}</h3>
                <small>{c.culture.scene}</small>
                <p>{c.culture.literal}</p>
                <p>{c.meaning}</p>
                <div className="review-example">
                  {c.culture.pattern && (
                    <small>套用句式 · {c.culture.pattern}</small>
                  )}
                  <p>{c.example}</p>
                  {c.culture.exampleZh && <small>{c.culture.exampleZh}</small>}
                  <p>
                    {c.culture.pitfall
                      ? "避坑提醒 · " + c.culture.pitfall
                      : c.culture.tone}
                  </p>
                </div>
              </>
            ) : (
              <h2>{c.meaning}</h2>
            )}
            {c.photo && (
              <Photo key={c.photo} id={c.photo} inline={!!c.culture} />
            )}
            <small>{c.source.title}</small>
            {input && <p>你的回答 · {input}</p>}
          </div>
          <p>
            {forgot
              ? "已忘记，请选重来。"
              : assisted
                ? "本次为辅助学习，10 分钟后再独立试试。"
                : "对照原句自评，答错请选重来。"}
          </p>
          <div className="ratings">
            {grades.map((g, i) => (
              <button
                disabled={i !== 0 && (forgot || assisted)}
                className="grade"
                key={g}
                onClick={() => commit(g)}
              >
                {["重来", "困难", "记住", "轻松"][i]}
                <small>{["Again", "Hard", "Good", "Easy"][i]}</small>
                <small>
                  {intervals[i] < DAY ? "10 分钟" : intervals[i] / DAY + " 天"}
                </small>
              </button>
            ))}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
function download(json: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([json], { type: "application/json" }),
  );
  link.download = "study-hub-" + Date.now() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function Settings({ db, close }: { db: Library; close: () => void }) {
  const [policy, set] = useState(db.policy),
    [plan, preview] = useState<ReturnType<typeof inspect>>(),
    [error, fail] = useState("");
  function apply(data: Library, restore = false) {
    try {
      write(data, db, restore);
      close();
      toast(restore ? "已恢复，原库副本已保留" : "已保存策略");
    } catch (e) {
      fail(String(e));
    }
  }
  return (
    <Modal title="策略与备份" close={close}>
      {(
        [
          "dailyBudget",
          "newCardLimit",
          "desiredRetention",
          "dayCutoffHour",
        ] as const
      ).map((k, i) => (
        <label className="block" key={k}>
          {
            [
              "每日尝试预算",
              "每日新卡上限",
              "目标留存率（0.70–0.99）",
              "日切小时（0–23）",
            ][i]
          }
          <input
            type="number"
            step={i === 2 ? 0.01 : 1}
            value={policy[k]}
            onChange={(e) => set({ ...policy, [k]: Number(e.target.value) })}
          />
        </label>
      ))}
      <button
        aria-pressed={policy.vacationMode}
        onClick={() => set({ ...policy, vacationMode: !policy.vacationMode })}
      >
        假期暂停新卡 · {policy.vacationMode ? "开" : "关"}
      </button>
      <button
        className="primary w-full"
        disabled={!valid(policy)}
        onClick={() => apply({ ...db, policy })}
      >
        保存策略
      </button>
      <small className="block">
        日切按 {zone()}。学习 JSON
        含原句、作答与策略，请私密保存。包含预约单、划线与读书笔记。同 ID
        以本机为准。书籍文件、录音与观后锐评需另存。
      </small>
      <button
        className="chip"
        onClick={() => download(JSON.stringify(backup(db)))}
      >
        导出 JSON
      </button>
      {localStorage.getItem(key + ":previous") && (
        <button
          onClick={() => download(localStorage.getItem(key + ":previous")!)}
        >
          下载恢复前副本
        </button>
      )}
      <label className="block">
        导入恢复
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            preview(undefined);
            fail("");
            if (f)
              try {
                preview(inspect(JSON.parse(await f.text()), db));
              } catch {
                fail("版本、清单、历史或 ID 冲突，未写入。请核对备份。");
              }
          }}
        />
      </label>
      {plan && (
        <>
          <p>
            新增 {plan.added} 卡，合并 {plan.merged} 条作答，跳过 {plan.skipped}{" "}
            张已有卡。将替换策略。
          </p>
          <header>
            <button onClick={() => preview(undefined)}>取消</button>
            <button className="primary" onClick={() => apply(plan.data, true)}>
              确认恢复
            </button>
          </header>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
}
function score({ n, correct }: { n: number; correct: number }) {
  return n
    ? Math.round((100 * correct) / n) + "%（" + correct + "/" + n + "）"
    : "样本不足";
}
export default function Review() {
  const { db, now, error } = useLibrary(),
    [active, start] = useState(false),
    [panel, open] = useState(""),
    [session, set] = useState(""),
    [pin, hold] = useState("");
  useEffect(() => {
    set(crypto.randomUUID());
    start(new URLSearchParams(location.search).has("start"));
  }, []);
  // Freeze the presented card while the learner is typing. Recompute after commit.
  const presented = useRef<{ version: string; now: Date } | null>(null);
  if (!db) return <Loading error={error} />;
  const version = [
    db.attempts.length,
    db.attempts.findLast((a) => !a.undone)?.eventId,
    session,
  ].join("/");
  if (!active) presented.current = null;
  else if (presented.current?.version !== version)
    presented.current = { version, now };
  const clock = presented.current?.now || now;
  const q = queue(db, clock, zone()),
    s = stats(db, now, zone()),
    current = q.items.find((p) => p.cardId === pin) || q.items[0];
  const last = db.attempts.findLast((a) => !a.undone);
  if (!current) presented.current = null;
  const done = q.today.filter((a) => a.sessionId === session);
  function save(next: Library) {
    try {
      write(next, db!);
      return true;
    } catch (e) {
      report(e);
      return false;
    }
  }
  return (
    <div className="stack">
      <header>
        <h1>生词复习</h1>
        <div className="flex gap-4">
          {["学习复盘", "策略设置", "全部词库"].map((x) => (
            <button key={x} onClick={() => open(x)}>
              {x}
            </button>
          ))}
        </div>
      </header>
      <div className="panel">
        <header>
          <Summary db={db} now={now} />
          {current &&
            (active ? (
              <button
                onClick={() => {
                  start(false);
                  history.replaceState(history.state, "", location.pathname);
                }}
              >
                提前结束
              </button>
            ) : (
              <button
                className="primary"
                onClick={() => {
                  hold("");
                  start(true);
                }}
              >
                开始今日复习
              </button>
            ))}
          {!q.remainingBudget && (
            <button
              className="chip"
              onClick={() => {
                if (
                  save({
                    ...db,
                    extra: {
                      date: q.date,
                      count: q.budget - db.policy.dailyBudget + 5,
                    },
                  })
                )
                  start(true);
              }}
            >
              自主加练 5 题
            </button>
          )}
          {last && (
            <button
              className="action"
              onClick={() => {
                if (save(undo(db))) {
                  hold(last.cardId);
                  start(true);
                  toast("已撤销，排期已恢复");
                }
              }}
            >
              <Undo2 />
              撤销上一题
            </button>
          )}
        </header>
      </div>
      {active && current ? (
        <Practice
          key={current.cardId + db.attempts.length + (last?.eventId || "")}
          p={current}
          db={db}
          sessionId={session}
        />
      ) : (
        <p>
          {current
            ? "随时可以暂停，已提交的进度会保留。"
            : "本轮暂无可练题。可从书库或精听稿点词加入复习。"}
        </p>
      )}
      {(!active || !current) && done.length > 0 && (
        <div className="panel">
          本轮独立答对{" "}
          {
            done.filter((a) => a.firstTryOutcome === "independent_correct")
              .length
          }{" "}
          题 · 借助提示 {done.filter((a) => a.usedHint).length} 次 · 待再练{" "}
          {
            db.progress.filter(
              (p) => p.state === "learning" || p.state === "relearning",
            ).length
          }{" "}
          题
        </div>
      )}
      {panel === "策略设置" && <Settings db={db} close={() => open("")} />}
      {panel === "学习复盘" && (
        <Modal title={panel} close={() => open("")}>
          <p>独立首答正确率 · {score(s.overall)}</p>
          <small>每卡每学习日只看首次作答，排除辅助和跳过。</small>
          <p>
            借助提示 {s.hints} 次 · 最老积压 {q.oldest} 天
          </p>
          <p>第 7 日独立复习表现 · {score(s.delayed)}</p>
          <small>
            首次学习后的第 7 个学习日，独立首答覆盖 {s.delayed.n} / {s.eligible}
            。均为自评。
          </small>
        </Modal>
      )}
      {panel === "全部词库" && (
        <Modal title={panel} close={() => open("")}>
          {db.contents.map((c) => (
            <div key={c.id}>
              <header>
                <b>{c.word}</b>
                {!c.known &&
                  !db.cards.some(
                    (x) => x.contentId === c.id && x.direction === "listening",
                  ) && (
                    <button
                      className="action"
                      onClick={() => {
                        const d = structuredClone(db);
                        add(d, c, "listening");
                        if (save(d)) toast("已加入听音辨义");
                      }}
                    >
                      加入听音题
                    </button>
                  )}
                <button
                  onClick={() =>
                    save({
                      ...db,
                      contents: db.contents.map((x) =>
                        x === c ? { ...c, known: !c.known } : x,
                      ),
                    })
                  }
                >
                  {c.known ? "恢复复习" : "标记认识"}
                </button>
              </header>
              {c.meaning}
            </div>
          ))}
        </Modal>
      )}
    </div>
  );
}
