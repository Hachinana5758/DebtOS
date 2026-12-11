import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  ReceiptText,
  RotateCcw,
  Trash2,
  Wallet,
} from 'lucide-react';
import { DebtAccount, PaymentLog } from '../types';
import {
  fmtTHB,
  formatMonthKeyThai,
  getCurrentMonthKey,
} from '../lib/financeEngine';

interface CalendarTabProps {
  debts: DebtAccount[];
  payments: PaymentLog[];
  onTogglePaidMonth: (debt: DebtAccount, monthKey: string) => void;
  onResetPaidMonth: (monthKey: string) => void;
  onOpenPayment: (debt: DebtAccount) => void;
  onDeletePayment: (paymentId: string) => void;
}

export const CalendarTab: React.FC<CalendarTabProps> = ({
  debts,
  payments,
  onTogglePaidMonth,
  onResetPaidMonth,
  onOpenPayment,
  onDeletePayment,
}) => {
  const [monthKey, setMonthKey] = useState(() => getCurrentMonthKey());
  const todayDay = new Date().getDate();
  const isCurrentMonth = monthKey === getCurrentMonthKey();

  const activeDebts = useMemo(
    () => [...debts].filter((d) => d.balance > 0).sort((a, b) => a.dueDay - b.dueDay),
    [debts]
  );

  const paidCount = useMemo(
    () => activeDebts.filter((d) => d.paidMonths.includes(monthKey)).length,
    [activeDebts, monthKey]
  );

  const dueSoonCount = useMemo(() => {
    if (!isCurrentMonth) return 0;
    return activeDebts.filter((d) => {
      if (d.paidMonths.includes(monthKey)) return false;
      const diff = d.dueDay - todayDay;
      return diff >= 0 && diff <= 3;
    }).length;
  }, [activeDebts, isCurrentMonth, monthKey, todayDay]);

  const byDayMap = useMemo(() => {
    const map = new Map<number, DebtAccount[]>();
    for (const d of activeDebts) {
      const list = map.get(d.dueDay) || [];
      list.push(d);
      map.set(d.dueDay, list);
    }
    return map;
  }, [activeDebts]);

  const monthPayments = useMemo(
    () => payments.filter((p) => p.monthKey === monthKey),
    [payments, monthKey]
  );

  const totalPaidThisMonth = useMemo(
    () => monthPayments.reduce((s, p) => s + p.amount, 0),
    [monthPayments]
  );

  return (
    <div className="space-y-8">
      {/* Summary & Controls */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              ปฏิทินวันครบกำหนด &amp; เช็กลิสต์จ่ายประจำเดือน
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              จ่ายตรงเวลาทุกงวดเพื่อรักษาประวัติเครดิตบูโรสถานะ 10 ต่อเนื่องก่อนยื่นกู้ซื้อรถ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="month"
              value={monthKey}
              onChange={(e) => {
                if (e.target.value) setMonthKey(e.target.value);
              }}
              aria-label="เลือกรอบเดือน"
              className="px-3 py-1.5 text-xs font-medium num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
            <button
              type="button"
              onClick={() => onResetPaidMonth(monthKey)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              รีเซ็ตเช็กลิสต์รอบนี้
            </button>
          </div>
        </div>

        {/* Progress Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-slate-900 dark:text-white">
              รอบบิล {formatMonthKeyThai(monthKey)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="num-tabular">
              จ่ายแล้ว {paidCount}/{activeDebts.length} บัญชี
            </span>
            {dueSoonCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-400 font-medium inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  ใกล้ครบกำหนดใน 3 วัน ({dueSoonCount} รายการ)
                </span>
              </>
            )}
          </div>
          {totalPaidThisMonth > 0 && (
            <div className="num-tabular font-medium text-emerald-700 dark:text-emerald-400">
              บันทึกยอดจ่ายจริงรอบนี้แล้ว {fmtTHB(totalPaidThisMonth)}
            </div>
          )}
        </div>

        {/* Checklist & Calendar Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Monthly Checklist */}
          <div className="lg:col-span-6 space-y-2">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 pb-1">
              รายการครบกำหนดชำระ ({activeDebts.length})
            </h3>
            {activeDebts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                ไม่มีบัญชีหนี้ที่ต้องชำระในรอบบิลนี้
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                {activeDebts.map((debt) => {
                  const isPaid = debt.paidMonths.includes(monthKey);
                  const diff = debt.dueDay - todayDay;
                  const isSoon = isCurrentMonth && !isPaid && diff >= 0 && diff <= 3;
                  const isPastDue = isCurrentMonth && !isPaid && diff < 0;

                  return (
                    <div
                      key={debt.id}
                      className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <label className="flex items-start gap-3 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={isPaid}
                          onChange={() => onTogglePaidMonth(debt, monthKey)}
                          className="w-4 h-4 mt-0.5 accent-teal-600 rounded shrink-0"
                        />
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-semibold truncate ${
                              isPaid
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            วันที่ {debt.dueDay} · {debt.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 num-tabular">
                            {debt.institution} · ขั้นต่ำ {fmtTHB(debt.minPayment)}
                            {isPaid
                              ? ' · ชำระแล้ว'
                              : isPastDue
                                ? ' · เลยวันครบกำหนด'
                                : isSoon
                                  ? ` · ครบใน ${diff === 0 ? 'วันนี้' : `${diff} วัน`}`
                                  : ''}
                          </div>
                        </div>
                      </label>

                      <div className="flex items-center gap-2 shrink-0">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            จ่ายแล้ว
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenPayment(debt)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            บันทึกยอดจ่าย
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 1-31 Calendar Grid */}
          <div className="lg:col-span-6 space-y-2">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 pb-1">
              ปฏิทินวันที่ 1 – 31
            </h3>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
                const items = byDayMap.get(day) || [];
                const hasItems = items.length > 0;
                const allPaid = hasItems && items.every((d) => d.paidMonths.includes(monthKey));
                const isToday = isCurrentMonth && day === todayDay;

                return (
                  <div
                    key={day}
                    title={
                      hasItems
                        ? items.map((d) => `${d.name}: ขั้นต่ำ ${fmtTHB(d.minPayment)}`).join(', ')
                        : `วันที่ ${day}`
                    }
                    className={`min-h-[54px] p-1.5 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                      isToday
                        ? 'border-teal-600 dark:border-teal-400 bg-teal-50/50 dark:bg-teal-950/40'
                        : hasItems
                          ? allPaid
                            ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30'
                            : 'border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/30'
                          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-semibold num-tabular ${
                          isToday
                            ? 'text-teal-700 dark:text-teal-300'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {day}
                      </span>
                      {isToday && (
                        <span className="text-[10px] font-medium text-teal-700 dark:text-teal-300">
                          วันนี้
                        </span>
                      )}
                    </div>
                    {hasItems && (
                      <div className="text-[10px] font-medium truncate text-slate-700 dark:text-slate-200">
                        {items.length === 1 ? items[0].name : `${items.length} บัญชี`}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Payment Ledger History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              สมุดบันทึกการชำระหนี้จริง (Payment Ledger)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              ประวัติการจ่ายที่หักลดยอดหนี้อัตโนมัติพร้อมแยกสัดส่วนตัดเงินต้นและดอกเบี้ย
            </p>
          </div>
        </div>

        {payments.length === 0 ? (
          <div className="py-10 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
            ยังไม่มีบันทึกการจ่ายจริง กดปุ่ม "บันทึกยอดจ่าย" ที่บัญชีหนี้เพื่อเริ่มบันทึกรายการแรก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3">รอบเดือน</th>
                  <th className="py-3 px-3">บัญชี / หมายเหตุ</th>
                  <th className="py-3 px-3 text-right">ยอดที่จ่าย</th>
                  <th className="py-3 px-3 text-right">ตัดเงินต้น</th>
                  <th className="py-3 px-3 text-right">ดอกเบี้ยโดยประมาณ</th>
                  <th className="py-3 pl-3 pr-5 text-right">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {payments.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3 pl-5 pr-3 text-xs font-medium text-slate-600 dark:text-slate-400 num-tabular whitespace-nowrap">
                      {formatMonthKeyThai(log.monthKey)}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {log.debtName}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          · {log.institution}
                        </span>
                      </div>
                      {log.note && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {log.note}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-slate-900 dark:text-white num-tabular whitespace-nowrap">
                      {fmtTHB(log.amount)}
                    </td>
                    <td className="py-3 px-3 text-right text-emerald-700 dark:text-emerald-400 font-medium num-tabular whitespace-nowrap">
                      {fmtTHB(log.principalPaid)}
                    </td>
                    <td className="py-3 px-3 text-right text-rose-600 dark:text-rose-400 num-tabular whitespace-nowrap">
                      {fmtTHB(log.interestPaid)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => onDeletePayment(log.id)}
                        aria-label={`ลบบันทึกการจ่าย ${log.debtName}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
