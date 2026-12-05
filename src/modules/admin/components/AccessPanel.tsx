"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { PERMISSION_MATRIX, ROLE_LABELS, ROLES, type Permission, type Role } from "@core/permissions";
import { defaultFeatures, featureGroups, type Feature, type FeatureOverrides } from "@core/permissions/features";
import { toFaDigits } from "@core/formatting";
import { ErrorState, LoadingState } from "@components/feedback";
import type { AccessHistoryRow, AccessRole } from "../services/access.service";
import type { AdminUserRow } from "../services/user.service";
import { accountScopes, accountStatus, UserManager } from "./UserManager";
import { AccessDialog, AccessTable } from "./AccessUi";

const tabs = [["users", "کاربران"], ["roles", "نقش‌ها و دسترسی‌ها"], ["history", "سابقه تغییرات"]] as const;
const path = "/api/admin/access";
const permissionLabels: Record<Permission, string> = {
  "leads.view": "مشاهده سرنخ‌ها", "leads.create": "ثبت سرنخ", "leads.edit": "ویرایش سرنخ", "leads.viewAll": "مشاهده همه سرنخ‌ها",
  "leads.assign": "تخصیص کارشناس", "leads.import": "ورود گروهی سرنخ", "orders.view": "مشاهده فاکتورها", "orders.create": "ثبت فاکتور",
  "orders.edit": "ویرایش فاکتور", "orders.status.change": "تغییر مرحله سفارش", "production.view": "مشاهده تولید",
  "production.edit": "عملیات تولید", "inventory.view": "مشاهده موجودی", "inventory.moves": "ثبت گردش، ورود و خروج انبار",
  "purchasing.view": "مشاهده خریدها", "purchasing.edit": "ثبت و اصلاح خرید", "purchasing.approve": "تأیید خرید",
  "finance.view": "مشاهده امور مالی", "finance.edit": "عملیات مالی", "finance.approve": "تأیید مالی",
  "customers.view": "مشاهده مشتریان", "customers.create": "ثبت مشتری", "customers.edit": "ویرایش مشتری",
  "catalog.products.read": "مشاهده محصولات", "catalog.materials.read": "مشاهده مواد اولیه", "catalog.bom.read": "مشاهده فرمول تولید",
  "catalog.suppliers.read": "مشاهده تأمین‌کنندگان", "catalog.products.edit": "ویرایش محصولات", "catalog.materials.edit": "ویرایش مواد اولیه",
  "catalog.bom.edit": "ویرایش فرمول تولید", "catalog.suppliers.edit": "ویرایش تأمین‌کنندگان", "admin.lists": "مدیریت فهرست‌ها",
  "admin.users": "مدیریت کاربران و نقش‌ها", "admin.settings": "ویرایش اطلاعات پایه", "reports.view": "مشاهده گزارش‌ها",
  "money.view": "مشاهده مبالغ", "staff.manage": "مدیریت کارکنان",
};

type Modal =
  | { mode: "role"; role: AccessRole | null }
  | { mode: "delete"; role: AccessRole }
  | { mode: "features"; role: AccessRole; user?: AdminUserRow }
  | { mode: "inspect"; role: AccessRole; user: AdminUserRow }
  | { mode: "history"; entry: AccessHistoryRow };

const accessGroups = [
  ["مدیریت سیستم", /^(admin|catalog|staff)/],
  ["فروش", /^(leads|orders|customers)/],
  ["انبار دپو", /^inventory/],
  ["مالی و تولید", /^(finance|purchasing|production|money|reports)/],
] as const;
const statuses = { active: "فعال", pending: "در انتظار فعال‌سازی", disabled: "غیرفعال" } as const;
const time = new Intl.DateTimeFormat("fa-IR", { calendar: "persian", timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" });

export function AccessPanel({ canEdit, title }: { canEdit: boolean; title: string }) {
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("users");
  const [modal, setModal] = useState<Modal | null>(null);
  const query = useQuery({ queryKey: [...queryKeys.admin.access(), "roles"], queryFn: () => apiFetch<{ items: AccessRole[] }>(path) });
  const roles = query.data?.items ?? [];
  const close = () => setModal(null);
  function showUser(mode: "inspect" | "features", user: AdminUserRow) {
    const role = roles.find(({ key }) => key === user.roles[0]);
    if (role) setModal({ mode, role, user });
  }

  return <div className="demo-products access-workspace">
    <div className="page-head"><div className="title-group"><h1>{title}</h1></div></div>
    <nav className="access-main-tabs" aria-label="کاربران و دسترسی‌ها">
      {tabs.map(([key, label]) => <button type="button" className="btn subtle" key={key} data-tab={key} aria-controls="access-results" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
    </nav>
    <section id="access-results">
      {query.isLoading ? <LoadingState label="بارگذاری نقش‌ها…" /> : query.isError ? <ErrorState message={query.error.message} /> : <>
        {tab === "users" && <UserManager canEdit={canEdit} roles={roles} onInspect={(user) => showUser("inspect", user)} onFeatures={(user) => showUser("features", user)} />}
        {tab === "roles" && <>
          <div className="access-role-tools">
            {canEdit && <button className="btn primary" type="button" data-action="new-role" data-id="" onClick={() => setModal({ mode: "role", role: null })}>{"\uFF0B ایجاد نقش"}</button>}
          </div>
          <AccessTable headers={["نقش", "تعداد کاربران", "اقدام"]} rows={roles.map((role) => ({ id: role.key, cells: [
            <span key="role">{role.name}{role.description && <small>{role.description}</small>}</span>, toFaDigits(role.users),
            <span key="actions">
              {canEdit && <button className="btn subtle" type="button" data-action="edit-role" data-id={role.key} onClick={() => setModal({ mode: "role", role })}>ویرایش مجوزهای عملیاتی</button>}
              <button className="btn subtle" type="button" data-action="role-features" data-id={role.key} onClick={() => setModal({ mode: "features", role })}>امکانات پنل</button>
              {canEdit && role.custom && <button className="btn subtle" type="button" data-action="delete-role" data-id={role.key} onClick={() => setModal({ mode: "delete", role })}>حذف نقش</button>}
            </span>,
          ] }))} />
        </>}
        {tab === "history" && <AccessHistory onOpen={(entry) => setModal({ mode: "history", entry })} />}
      </>}
    </section>
    <p className="hint access-demo-note">تغییرات دسترسی در سامانه ذخیره می‌شوند.</p>
    {modal?.mode === "role" && <RoleDialog role={modal.role} onClose={close} />}
    {modal?.mode === "delete" && <DeleteDialog role={modal.role} onClose={close} />}
    {modal?.mode === "features" && <FeatureDialog role={modal.role} user={modal.user} onClose={close} canEdit={canEdit} />}
    {modal?.mode === "inspect" && <AccessDialog title="دسترسی‌های کاربر" onClose={close}>
      <p>{[modal.user.displayName ?? modal.user.name, modal.role.name, ...accountScopes(modal.user, modal.role), statuses[accountStatus(modal.user)]].join(" · ")}</p>
      <ul>{accountStatus(modal.user) === "active" && modal.role.permissions.map((permission) => <li key={permission}>{permissionLabels[permission]}</li>)}</ul>
    </AccessDialog>}
    {modal?.mode === "history" && <AccessDialog title="جزئیات تغییر" onClose={close}>
      <p>قبل</p><pre>{JSON.stringify(modal.entry.before ?? {}, null, 2)}</pre>
      <p>بعد</p><pre>{JSON.stringify(modal.entry.after ?? {}, null, 2)}</pre>
    </AccessDialog>}
  </div>;
}

function DeleteDialog({ role, onClose }: { role: AccessRole; onClose: () => void }) {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => apiFetch<void>(path + "?key=" + encodeURIComponent(role.key), { method: "DELETE" }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: queryKeys.admin.access() }); onClose(); },
  });
  return <AccessDialog title="حذف نقش" submit="حذف نقش" busy={mutation.isPending} error={mutation.error?.message} onClose={onClose} onSubmit={() => mutation.mutate()}><p>{role.name}</p></AccessDialog>;
}

function RoleDialog({ role, onClose }: { role: AccessRole | null; onClose: () => void }) {
  const client = useQueryClient();
  const [base, setBase] = useState<Role>(role?.base ?? "depot");
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [permissions, setPermissions] = useState<Permission[]>(role?.permissions ?? []);
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const allowed = PERMISSION_MATRIX[base];
  const mutation = useMutation({
    mutationFn: () => apiFetch<{ key: string }>(path, { method: "PUT", json: { key: role?.key, name, description, base, permissions } }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: queryKeys.admin.access() }); void client.invalidateQueries({ queryKey: queryKeys.auth.all }); onClose(); },
  });
  const added = permissions.filter((permission) => !role?.permissions.includes(permission));
  const removed = (role?.permissions ?? []).filter((permission) => !permissions.includes(permission));
  const labels = (items: Permission[]) => items.map((item) => permissionLabels[item]).join("، ") || "—";

  if (review) return <AccessDialog title="خلاصه تغییرات دسترسی" submit="ثبت تغییرات" busy={mutation.isPending} error={mutation.error?.message}
    onClose={onClose} onSubmit={() => mutation.mutate()}>
    <p>کاربران تحت‌تأثیر · {toFaDigits(role?.users ?? 0)}</p>
    <p>افزوده · {labels(added)}</p><p>برداشته‌شده · {labels(removed)}</p>
    <button className="btn subtle" type="button" data-action="back" onClick={() => { mutation.reset(); setReview(false); }}>بازگشت به فرم</button>
  </AccessDialog>;
  return <AccessDialog title={role ? "ویرایش نقش" : "ایجاد نقش"} submit="مرور تغییرات" error={error} onClose={onClose} onSubmit={() => {
    if (!name.trim()) setError("نام نقش را وارد کنید.");
    else { setError(""); setReview(true); }
  }}>
    <label><span>نام نقش</span><input name="title" value={name} maxLength={96} onChange={(event) => setName(event.target.value)} /></label>
    <label><span>توضیح</span><input name="description" value={description} maxLength={250} onChange={(event) => setDescription(event.target.value)} /></label>
    {!role && <label><span>نوع محدوده</span><select name="base" value={base} onChange={(event) => { setBase(event.target.value as Role); setPermissions([]); }}>
      {ROLES.map((key) => <option value={key} key={key}>{ROLE_LABELS[key]}</option>)}
    </select></label>}
    {accessGroups.map(([label, match]) => <details key={label} open>
      <summary>{label}</summary>
      {Object.entries(permissionLabels).filter(([permission]) => match.test(permission)).map(([key, description]) => {
        const permission = key as Permission;
        return <label key={key}>
          <input type="checkbox" name="permission" value={key} checked={permissions.includes(permission)}
            disabled={!allowed.includes(permission) || (role?.key === "admin" && permission === "admin.users")}
            onChange={(event) => setPermissions(event.target.checked ? [...permissions, permission] : permissions.filter((item) => item !== permission))} />{description}
        </label>;
      })}
    </details>)}
  </AccessDialog>;
}

function FeatureDialog({ role, user, onClose, canEdit }: { role: AccessRole; user?: AdminUserRow; onClose: () => void; canEdit: boolean }) {
  const client = useQueryClient();
  const [group, setGroup] = useState(0);
  const groups = Object.entries(featureGroups);
  const inherited = role.features ?? defaultFeatures[role.base];
  const [enabled, setEnabled] = useState<Feature[]>([...inherited]);
  const [overrides, setOverrides] = useState<FeatureOverrides>(user?.featureOverrides ?? {});
  const mutation = useMutation({
    mutationFn: () => apiFetch<void>(path, { method: "PATCH", json: user
      ? { kind: "user-features", key: user.id, overrides }
      : { kind: "role-features", key: role.key, enabled } }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.admin.access() });
      void client.invalidateQueries({ queryKey: queryKeys.admin.users() });
      void client.invalidateQueries({ queryKey: queryKeys.auth.all });
      onClose();
    },
  });
  return <AccessDialog title={user ? "دسترسی‌های فردی" : "امکانات نقش · " + role.name} layout="features" submit={canEdit ? "ذخیره دسترسی‌ها" : undefined}
    busy={mutation.isPending} error={mutation.error?.message} onClose={onClose} onSubmit={() => mutation.mutate()}>
    <p className="access-feature-context">{user ? (user.displayName ?? user.name) + " · " + role.name : "تعداد کاربران این نقش · " + toFaDigits(role.users)}</p>
    {user && <p className="hint">«طبق نقش» یعنی دسترسی کاربر با تغییر مجوز نقش به‌روز می‌شود.</p>}
    <nav className="access-feature-tabs" aria-label="گروه‌های دسترسی">{groups.map(([label], index) => <button className="btn subtle" data-feature-tab={index}
      aria-pressed={index === group} key={label} type="button" onClick={() => setGroup(index)}>{label}</button>)}</nav>
    {groups.map(([label, items], index) => <section key={label} aria-label={label} data-feature-panel={index} hidden={index !== group}>
      {user && <div className="access-feature-row access-feature-heading"><span>امکان</span><span>پیش‌فرض نقش</span><span>دسترسی این کاربر</span></div>}
      {Object.entries(items).map(([name, text]) => {
        const feature = name as Feature;
        if (!user) return <label key={feature} className="access-role-feature">
          <input type="checkbox" data-feature={feature} checked={enabled.includes(feature)} disabled={!canEdit || (role.key === "admin" && feature === "view:users")}
            onChange={(event) => setEnabled(event.target.checked ? [...enabled, feature] : enabled.filter((item) => item !== feature))} />{text}
        </label>;
        const allowed = inherited.includes(feature);
        return <div className="access-feature-row" key={feature}>
          <strong>{text}</strong><span className="access-feature-default"><span className="access-mobile-label">پیش‌فرض نقش</span><span className={allowed ? "pill" : "pill amber"}>{allowed ? "مجاز" : "غیرمجاز"}</span></span>
          <select aria-label={"دسترسی به " + text} data-feature={feature} value={overrides[feature] === undefined ? "inherit" : overrides[feature] ? "allow" : "deny"}
            onChange={(event) => setOverrides({ ...overrides, [feature]: event.target.value === "inherit" ? undefined : event.target.value === "allow" })} disabled={!canEdit}>
            <option value="inherit">طبق نقش</option><option value="allow">مجاز</option><option value="deny" disabled={role.key === "admin" && feature === "view:users"}>غیرمجاز</option>
          </select>
        </div>;
      })}
    </section>)}
  </AccessDialog>;
}

function AccessHistory({ onOpen }: { onOpen: (row: AccessHistoryRow) => void }) {
  const query = useQuery({
    queryKey: [...queryKeys.admin.access(), "history"],
    queryFn: () => apiFetch<{ items: AccessHistoryRow[] }>(path + "?history=1"),
  });
  if (query.isLoading) return <LoadingState label="بارگذاری سابقه…" />;
  if (query.isError) return <ErrorState message={query.error.message} />;
  return <AccessTable headers={["رخداد", "مرجع", "زمان", "ثبت‌کننده", "جزئیات"]} rows={(query.data?.items ?? []).map((entry) => ({
    id: entry.id, cells: [entry.action, entry.subject, time.format(entry.at), entry.actor,
      <button className="btn subtle" type="button" data-action="event" data-id={entry.id} key="details" onClick={() => onOpen(entry)}>مشاهده</button>,
    ],
  }))} />;
}
