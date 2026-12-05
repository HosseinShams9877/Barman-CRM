"use client";

import { Fragment, useState, type FormEvent, type MouseEvent } from "react";
import { normalizePhone, toEnDigits, toFaDigits } from "@core/formatting";
import type { AdminUserRow } from "../services/user.service";
import type { AccessRole } from "../services/access.service";
import { roleScopes } from "../constants/accessScopes";
import { useAdminUsersQuery, useCreateUserMutation, useUpdateUserMutation } from "../hooks/useAdmin";
import { AccessDialog, AccessTable } from "./AccessUi";

const statuses = { active: "فعال", pending: "در انتظار فعال‌سازی", disabled: "غیرفعال" } as const;
const userHeaders = ["نام و نام کاربری", "نقش", "محدوده دسترسی", "وضعیت", "اقدام"];
const searchLabel = "جست‌وجوی نام یا نام کاربری";
const size = 10;

export function accountStatus(user: AdminUserRow) {
  return user.off ? "disabled" : user.pending ? "pending" : "active";
}

export function accountScopes(user: AdminUserRow, role?: AccessRole): readonly string[] {
  return user.scopes?.length ? user.scopes : role ? roleScopes[role.base] : [];
}

function UserEditor({ user, roles, onClose }: { user: AdminUserRow | null; roles: AccessRole[]; onClose: () => void }) {
  const [roleKey, setRole] = useState(user?.roles[0] ?? "sales");
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const create = useCreateUserMutation();
  const update = useUpdateUserMutation();
  const role = roles.find(({ key }) => key === roleKey);
  const allowed = role ? roleScopes[role.base] : [];
  const active = selected[roleKey] ?? (user && user.roles[0] === roleKey ? accountScopes(user, role) : allowed.slice(0, 1));

  async function submit(event: FormEvent<HTMLFormElement>) {
    const fields = new FormData(event.currentTarget);
    const text = (key: string) => String(fields.get(key) ?? "").trim();
    const name = text("full");
    const username = text("username").toLowerCase();
    const mobile = normalizePhone(text("mobile"));
    const password = String(fields.get("password") ?? "");
    if (!name) return setError("نام را وارد کنید.");
    if (!/^[a-z0-9][a-z0-9._-]{1,39}$/.test(username) && username !== user?.name) return setError("نام کاربری معتبر وارد کنید.");
    if (!(user && !mobile) && !/^09\d{9}$/.test(mobile)) return setError("شماره موبایل معتبر وارد کنید.");
    if (!role || !active.length) return setError("نقش و دست‌کم یک محدوده را انتخاب کنید.");
    if ((!user || password) && password.length < 6) return setError("رمز حداقل ۶ نویسه است.");

    setError("");
    const data = { name, role: roleKey, mobile, scopes: [...active] };
    try {
      if (user) await update.mutateAsync({ id: user.id, data: {
        ...data, ...(/^[a-z0-9][a-z0-9._-]{1,39}$/.test(username) ? { username } : {}), ...(password ? { password } : {}),
      } });
      else await create.mutateAsync({ ...data, username, password, pending: true });
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "ذخیره انجام نشد.");
    }
  }

  return <AccessDialog title={user ? "ویرایش کاربر" : "افزودن کاربر"} layout="user" submit={user ? "ذخیره تغییرات" : "ایجاد کاربر"} onClose={onClose} onSubmit={submit} error={error} busy={create.isPending || update.isPending}>
    <div className="access-grid">
      <label><span>نام و نام خانوادگی</span><input name="full" type="text" defaultValue={user?.displayName ?? user?.name} /></label>
      <label><span>نام کاربری</span><input name="username" type="text" defaultValue={user?.name} /></label>
      <label><span>موبایل</span><input name="mobile" type="tel" defaultValue={user?.mobile ?? ""} /></label>
      <label><span>نقش</span><select name="role" value={roleKey} onChange={(event) => setRole(event.target.value)}>
        {roles.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
      </select></label>
    </div>
    <fieldset className="access-scope">
      <legend data-scope-title="">{role?.base === "depot" ? "دپوهای مجاز" : "محدوده دسترسی"}</legend>
      <p className="hint" data-scope-hint="">{allowed.length > 1 ? "یک یا چند محدوده را انتخاب کنید." : "محدودهٔ پیش‌فرض این نقش"}</p>
      <div data-scope="">{allowed.map((scope) => <label className="access-scope-option" key={scope}>
        <input type="checkbox" name="scope" value={scope} checked={active.includes(scope)} onChange={(event) => setSelected({ ...selected, [roleKey]: event.target.checked ? [...active, scope] : active.filter((value) => value !== scope) })} /><span>{scope}</span>
      </label>)}</div>
    </fieldset>
    <label className="access-password"><span>{user ? "رمز جدید (اختیاری)" : "رمز اولیه"}</span><input name="password" type="password" autoComplete="new-password" /></label>
  </AccessDialog>;
}

function StatusDialog({ user, role, onClose }: { user: AdminUserRow; role?: AccessRole; onClose: () => void }) {
  const update = useUpdateUserMutation();
  const deactivate = accountStatus(user) === "active";
  return <AccessDialog title={deactivate ? "غیرفعال‌کردن حساب" : "فعال‌کردن حساب"} submit="تأیید" error={update.error?.message} busy={update.isPending} onClose={onClose}
    onSubmit={() => update.mutate({ id: user.id, data: { off: deactivate, pending: false } }, { onSuccess: onClose })}>
    <p>{[user.displayName ?? user.name, role?.name, ...accountScopes(user, role)].filter(Boolean).join(" · ")}</p>
  </AccessDialog>;
}

function positionMenu(event: MouseEvent<HTMLButtonElement>) {
  const menu = document.getElementById(event.currentTarget.getAttribute("popovertarget") ?? "");
  if (!menu) return;
  const rect = event.currentTarget.getBoundingClientRect();
  const above = window.innerHeight - rect.bottom < 165 && rect.top > 165;
  menu.style.setProperty("--menu-left", `${Math.max(8, Math.min(rect.right - 220, window.innerWidth - 228))}px`);
  menu.style.top = above ? "auto" : `${rect.bottom + 6}px`;
  menu.style.bottom = above ? `${window.innerHeight - rect.top + 6}px` : "auto";
}

export function UserManager({ canEdit, roles, onInspect, onFeatures }: {
  canEdit: boolean;
  roles: AccessRole[];
  onInspect: (user: AdminUserRow) => void;
  onFeatures: (user: AdminUserRow) => void;
}) {
  const query = useAdminUsersQuery();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(0);
  const [editor, setEditor] = useState<{ user: AdminUserRow | null } | null>(null);
  const [statusUser, setStatusUser] = useState<AdminUserRow | null>(null);
  const rolesByKey = new Map(roles.map((role) => [role.key, role]));
  const needle = toEnDigits(search).trim().toLowerCase();
  const rows = (query.data?.items ?? []).filter((user) => (!roleFilter || user.roles[0] === roleFilter) &&
    (!statusFilter || accountStatus(user) === statusFilter) && [user.name, user.displayName ?? ""].some((value) => value.toLowerCase().includes(needle)));
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages - 1);

  return <>
    <div className="access-user-tools">
      <input name="query" type="search" aria-label={searchLabel} placeholder={searchLabel} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
      <select name="roleFilter" aria-label="نقش" value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setPage(0); }}>
        <option value="">همه نقش‌ها</option>{roles.map(({ key, name }) => <option value={key} key={key}>{name}</option>)}
      </select>
      <select name="statusFilter" aria-label="وضعیت" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0); }}>
        <option value="">همه وضعیت‌ها</option>{Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      {canEdit && <button className="btn primary" type="button" data-action="new-user" data-id="" onClick={() => setEditor({ user: null })}>{"\uFF0B افزودن کاربر"}</button>}
    </div>
    {query.isPending ? <p>در حال بارگذاری کاربران…</p> : query.isError ? <p className="error" role="alert">{query.error.message}</p> :
      <AccessTable headers={userHeaders} rows={rows.slice(current * size, (current + 1) * size).map((user) => {
        const role = rolesByKey.get(user.roles[0] ?? "");
        const status = accountStatus(user);
        const menuId = `access-actions-${user.id}`;
        const dismiss = (action: () => void) => { document.getElementById(menuId)?.hidePopover(); action(); };
        return { id: user.id, cells: [
          <Fragment key="user"><strong>{user.displayName ?? user.name}</strong><small><bdi>{user.name}</bdi></small></Fragment>, role?.name ?? "—",
          accountScopes(user, role).join("، "), <span className={status === "active" ? "pill" : "pill amber"} key="status">{statuses[status]}</span>,
          <div className="access-row-actions" key="actions">
            {canEdit && <button className="btn subtle" type="button" data-action="edit-user" data-id={user.id} onClick={() => setEditor({ user })}>ویرایش</button>}
            <button className="btn subtle access-more" type="button" popoverTarget={menuId} aria-label={`اقدام‌های ${user.displayName ?? user.name}`} onClick={positionMenu}>{"\u22EF"}</button>
            <div className="access-row-menu" id={menuId} popover="auto">
              <button className="btn subtle" type="button" data-action="inspect" data-id={user.id} onClick={() => dismiss(() => onInspect(user))}>مشاهدهٔ مجوزهای عملیاتی</button>
              {canEdit && <>
                <button className="btn subtle" type="button" data-action="user-features" data-id={user.id} onClick={() => dismiss(() => onFeatures(user))}>تنظیم دسترسی فردی</button>
                <button className="btn subtle" type="button" data-action="status" data-id={user.id} onClick={() => dismiss(() => setStatusUser(user))}>{status === "active" ? "غیرفعال‌کردن حساب" : "فعال‌کردن حساب"}</button>
              </>}
            </div>
          </div>,
        ] };
      })} />}
    {pages > 1 && <div className="access-filters">
      {current > 0 && <button className="btn subtle" type="button" data-action="page" data-id={current - 1} onClick={() => setPage(current - 1)}>قبلی</button>}
      {toFaDigits(current + 1)} از {toFaDigits(pages)}
      {current + 1 < pages && <button className="btn subtle" type="button" data-action="page" data-id={current + 1} onClick={() => setPage(current + 1)}>بعدی</button>}
    </div>}
    {editor && <UserEditor user={editor.user} roles={roles} onClose={() => setEditor(null)} />}
    {statusUser && <StatusDialog user={statusUser} role={rolesByKey.get(statusUser.roles[0] ?? "")} onClose={() => setStatusUser(null)} />}
  </>;
}
