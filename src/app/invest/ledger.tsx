"use client";
import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Form, Modal, report } from "../ui";
import { type Holding, portfolio } from "@/lib/storage/private-portfolio";
import market from "../../../data/market-gold.json";

const price: Record<string, number> = {
  CNY: market.gold.cnyPerGram.value,
  USD: market.gold.xauUsd.value / 31.1035,
  CAD:
    market.gold.cnyPerGram.value /
    market.macro.find((x) => x.symbol === "CAD/CNY")!.value,
};
const money = (n: number) =>
  n.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export default function Ledger() {
  const [rows, set] = useState<Holding[]>([]),
    [edit, show] = useState<Partial<Holding> | null>(null),
    [ready, enable] = useState(false);
  useEffect(() => {
    let live = true;
    function refresh() {
      portfolio()
        .then((r) => {
          if (live) {
            set(r);
            enable(true);
          }
        })
        .catch(report);
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function save(p: Record<string, string>) {
    const quantity = Number(p.quantity),
      unitCost = Number(p.unitCost),
      asset = p.asset.trim();
    if (
      !asset ||
      quantity <= 0 ||
      unitCost < 0 ||
      !Number.isFinite(quantity * unitCost) ||
      !Number.isFinite(price[p.currency] * quantity)
    )
      throw Error("请检查标的、数量和均价");
    set(
      await portfolio({
        id: edit?.id ?? crypto.randomUUID(),
        asset,
        quantity,
        currency: p.currency,
        unitCost,
        note: p.note.trim(),
        gold: p.kind === "gold",
      }),
    );
    show(null);
  }
  function download() {
    if (!confirm("文件为明文，下载目录可能同步到云端。确认导出并自行保管？"))
      return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }),
    );
    link.download = "private-portfolio.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return (
    <article className="panel" id="ledger">
      <header>
        <h2>本机私密持仓账本</h2>
        <button disabled={!ready} className="primary" onClick={() => show({})}>
          新增持仓
        </button>
      </header>
      <p>
        <strong>
          <LockKeyhole className="inline" /> 仅存本机 IndexedDB，永不上传或进入
          GitHub 仓库
        </strong>
      </p>
      <small>
        仅当前浏览器和站点可用，清除站点数据会丢失。黄金按 {market.asOfDate}{" "}
        国际折算价估值，其他资产只计成本。
      </small>
      {Object.keys(price).map((c) => {
        const list = rows.filter((x) => x.currency === c);
        return (
          list.length > 0 && (
            <div key={c}>
              <p className="v7-note">
                {c} 成本合计{" "}
                {money(list.reduce((n, x) => n + x.quantity * x.unitCost, 0))} ·
                黄金估值{" "}
                {money(
                  list.reduce(
                    (n, x) => n + (x.gold ? x.quantity * price[c] : 0),
                    0,
                  ),
                )}
              </p>
              {list.map((x) => (
                <div className="v7-term" key={x.id}>
                  <div>
                    <b>
                      {x.asset} · {x.quantity}
                      {x.gold ? " 克" : " 份"}
                    </b>{" "}
                    × {money(x.unitCost)}
                    <br />
                    成本 {money(x.quantity * x.unitCost)}{" "}
                    {x.gold && " · 参考市值 " + money(x.quantity * price[c])}
                    <br />
                    <small>{x.note}</small>
                  </div>
                  <div className="flex gap-3">
                    <button onClick={() => show(x)}>编辑</button>
                    <button
                      onClick={() =>
                        confirm("永久删除本条记录？") &&
                        portfolio(x.id).then(set).catch(report)
                      }
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        );
      })}
      <div className="flex flex-wrap justify-between">
        <button disabled={!rows.length} onClick={download}>
          导出本机私有 JSON
        </button>
        <button
          disabled={!rows.length}
          onClick={() =>
            confirm(
              "清空后无法恢复，请先妥善保管导出文件。确认清空全部记录？",
            ) && portfolio(null).then(set).catch(report)
          }
        >
          清空本机账本
        </button>
      </div>
      {edit && (
        <Modal
          title={edit.id ? "编辑持仓" : "新增持仓"}
          close={() => show(null)}
        >
          <Form save={save}>
            <label>
              标的
              <input
                required
                name="asset"
                autoComplete="off"
                defaultValue={edit.asset}
              />
            </label>
            <label>
              类别
              <select
                name="kind"
                defaultValue={edit.gold === false ? "other" : "gold"}
              >
                <option value="gold">黄金（克）</option>
                <option value="other">其他资产（份）</option>
              </select>
            </label>
            <label>
              数量 / 克重
              <input
                type="number"
                required
                min="0"
                step="any"
                name="quantity"
                defaultValue={edit.quantity}
              />
            </label>
            <label>
              币种
              <select name="currency" defaultValue={edit.currency}>
                {Object.keys(price).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              成本均价
              <input
                type="number"
                required
                min="0"
                step="any"
                name="unitCost"
                defaultValue={edit.unitCost}
              />
            </label>
            <label>
              备注
              <input name="note" autoComplete="off" defaultValue={edit.note} />
            </label>
          </Form>
        </Modal>
      )}
    </article>
  );
}
