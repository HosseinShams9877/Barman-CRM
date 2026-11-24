import { AdminPage } from "@modules/admin";

/**
 * /admin/accounttypes — تب «انواع حساب» (فاز ۱۰).
 *
 * همان صفحه /admin با تب اولیه accounttypes. مجوز واقعی در مسیر API
 * است (admin.settings — CD-05/R-02)؛ این مسیر فقط لایه نمایش است.
 */
export default function AdminAccountTypesRoute() {
  return (
    <div className="container-app py-8">
      <AdminPage initialTab="accounttypes" />
    </div>
  );
}
