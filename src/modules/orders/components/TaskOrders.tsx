"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@components/shared/PageHeader";
import { Icon } from "@components/ui/Icon";
import { ErrorState, LoadingState } from "@components/feedback";
import { ROLE_LABELS } from "@core/permissions";
import { formatNumber, toFaDigits } from "@core/formatting";
import type { TaskDefinition } from "@modules/home/constants/tasks";
import { getStageByStep, LAST_STAGE_STEP } from "../constants";
import { useOrdersQuery } from "../hooks/useOrders";
import { invoiceAmount } from "../lib/invoiceDisplay";
import type { OrderListItem, OrderListItemNoMoney } from "../types/order.types";

type Order = OrderListItem | OrderListItemNoMoney;
type PanelRole = "sales" | "management";

function remaining(ms: number): string {
  const minutes = Math.floor(Math.abs(ms) / 60_000);
  const hours = Math.floor(minutes / 60);
  if (!minutes && !ms) return "گذشته";
  if (hours >= 48) return toFaDigits(Math.round(hours / 24)) + " روز";
  if (hours >= 1) return toFaDigits(hours) + " ساعت" +
    (minutes % 60 && hours < 6 ? " و " + toFaDigits(minutes % 60) + " دقیقه" : "");
  return toFaDigits(minutes) + " دقیقه";
}

function taskHref(order: Order, task: TaskDefinition, role: PanelRole) {
  const id = encodeURIComponent(order.id);
  if (role === "management" && task.key === "approve") return "/?id=" + id;
  return "/orders/" + id + (task.info ? "" : "?task=" + encodeURIComponent(task.key));
}

function TaskRow({ order, task, role, first, now }: { order: Order; task: TaskDefinition; role: PanelRole; first?: boolean; now: number }) {
  const router = useRouter();
  const href = taskHref(order, task, role);
  const info = order.taskDetails;
  const amount = "calc" in order ? order.calc.total : info?.total;
  const delta = (info?.deadline ?? now) - now;
  const late = delta < 0;
  return <article className={first ? "q-row first" : "q-row"} data-go={order.id} tabIndex={0}
    onClick={(event) => { if (!(event.target instanceof Element && event.target.closest("a"))) router.push(href); }}
    onKeyDown={(event) => { if (event.target === event.currentTarget && event.key === "Enter") router.push(href); }}>
    <div className={late ? "q-due late" : delta < 14_400_000 ? "q-due soon" : "q-due"}>
      <b>{remaining(delta)}</b><small>{late ? "دیر شده" : "مانده"}</small>
    </div>
    <div className="q-main">
      <div className="q-t"><b className="ltr">{order.id}</b><span>{order.accountName || "—"}</span>
        {info?.customerCity && !task.info && <small>{info.customerCity}</small>}
        {first && <em className="q-first">اول این</em>}
        {task.info && <small>کارشناس: {order.ownerName || "—"}</small>}
      </div>
      <p className="q-it">{info?.items.map((item, index) => <span key={index}>
        {index > 0 && "، "}{item.name} <b>{formatNumber(item.qty)}</b>
      </span>)}{order.itemCount > 2 && ` و ${toFaDigits(order.itemCount - 2)} قلم دیگر`}
        {amount === undefined ? null : <> · <b className="q-m">{invoiceAmount(amount)} تومان</b></>}
      </p>
      {task.key === "nochq" && info?.incompleteCheques ? <div className="q-ex">
        <span className="q-tag orange">{toFaDigits(info.incompleteCheques)} چک ناقص</span>
      </div> : null}
      {order.stage === 1 && info?.returnNote && <div className="q-ex"><span className="q-tag red">برگشت خورده: {info.returnNote}</span></div>}
    </div>
    <Link className={task.info ? "btn q-go" : "btn btn-primary q-go"} href={href}>
      {task.info ? "دیدن پرونده" : task.name + " ←"}
    </Link>
  </article>;
}

export function TaskOrders({ task, role, canView, canCreate }: { task: TaskDefinition; role: PanelRole; canView: boolean; canCreate: boolean }) {
  const [now] = useState(() => Date.now());
  const [page, setPage] = useState(1);
  const query = useOrdersQuery({ status: "open", ownerId: null, q: "", page, pageSize: 200, stage: null, task: task.key }, canView);
  const rows = (query.data?.items ?? []).slice().sort((a, b) => (a.taskDetails?.deadline ?? 0) - (b.taskDetails?.deadline ?? 0));
  const stage = rows[0] ? getStageByStep(rows[0].stage) : undefined;
  const next = stage ? getStageByStep(Math.min(stage.step + 1, LAST_STAGE_STEP)) : undefined;
  const late = rows.filter((order) => (order.taskDetails?.deadline ?? now) < now).length;
  const groups = [...new Set(rows.map((row) => row.stage))].sort((a, b) => a - b);
  if (!canView) return <p className="error" role="alert">دسترسی به سفارش‌ها را ندارید.</p>;

  return <div className="task-orders" id="queue">
    <PageHeader title={task.name} description={task.desc} icon={task.icon}>
      {task.key === "draft" && canCreate && <Link href="/orders/new?from=draft" className="btn btn-primary"><Icon name="filePlus" size="icon-sm" />پیش‌فاکتور جدید</Link>}
    </PageHeader>
    {query.isPending ? <LoadingState label="بارگذاری سفارش‌ها…" />
      : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : rows.length === 0 ? <section className="card task-empty">
          <p><Icon name="checkCircle" /> کاری در این صف نیست.</p>
          <Link className="btn" href="/">بازگشت به میز کار</Link>
        </section>
          : task.info ? <>
            <p className="q-info"><svg className="icon-sm" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"
              fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10v1" /></svg>
              <span>این فهرست فقط برای <b>پیگیری</b> است. کار هر گروه دست کسی است که در عنوانش آمده؛ اگر گیر کرده، با همان شخص هماهنگ کنید.</span></p>
            <section className="card q-list">{groups.map((step) => {
              const matching = rows.filter((row) => row.stage === step);
              const stage = getStageByStep(step);
              return <div className="q-grp" key={step}>
                <div className="q-gh"><span className="q-sn">{toFaDigits(step)}</span>
                  <div><b>{stage?.label}</b>{stage && <small>دست {ROLE_LABELS[stage.who]}
                    {matching[0]?.taskDetails?.responsibleName ? " — " + matching[0].taskDetails.responsibleName : ""}</small>}</div>
                  <em>{toFaDigits(matching.length)}</em>
                </div>
                {matching.map((order) => <TaskRow key={order.id} order={order} task={task} role={role} now={now} />)}
              </div>;
            })}</section>
          </> : <>
            <section className="card q-how"><ol>
              <li><i>۱</i><span>از <b>بالای فهرست</b> شروع کنید؛ به ترتیب مهلت چیده شده</span></li>
              <li><i>۲</i><span>{stage?.action}</span></li>
              <li><i>۳</i><span>بعد از ثبت، سفارش خودکار می‌رود برای <b>{next && ROLE_LABELS[next.who]}</b></span></li>
            </ol></section>
            <section className="card q-list">
              <div className="q-h"><b>{toFaDigits(query.data?.total)} مورد منتظر شما</b>
                {late > 0 && <span className="red-t">{toFaDigits(late)} مورد دیر شده</span>}</div>
              {rows.map((order, index) => <TaskRow key={order.id} order={order} task={task} role={role} now={now} first={page === 1 && index === 0} />)}
            </section>
          </>}
    {(query.data?.total ?? 0) > 200 && <div className="toolbar">
      <button className="btn" type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>صفحهٔ قبل</button>
      <button className="btn" type="button" disabled={page * 200 >= (query.data?.total ?? 0)} onClick={() => setPage(page + 1)}>صفحهٔ بعد</button>
    </div>}
  </div>;
}
