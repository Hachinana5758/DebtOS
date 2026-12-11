import React, { useMemo, useState } from 'react';
import { Check, Copy, PhoneCall, ShieldCheck } from 'lucide-react';
import { DebtAccount } from '../types';
import { fmtNumber, fmtTHB } from '../lib/financeEngine';

interface BureauTabProps {
  debts: DebtAccount[];
  onNotify: (msg: string) => void;
}

const OVERDUE_IMPACTS = [
  {
    range: '1 – 30 วัน',
    severity: 'เตือนภัยระดับต้น',
    impact:
      'ยังไม่รายงานสถานะค้างในเครดิตบูโร แต่เริ่มมีค่าปรับล่าช้า ดอกเบี้ยผิดนัด และธนาคารเจ้าของบัตรบันทึกประวัติภายใน',
  },
  {
    range: '31 – 60 วัน',
    severity: 'กระทบคะแนนเครดิต',
    impact:
      'ขึ้นค้างชำระ 1 งวดในรายงาน NCB คะแนนเครดิตลดลง ควรชำระตรงเวลาต่อเนื่องอย่างน้อย 6–12 เดือนก่อนยื่นกู้ซื้อรถ',
  },
  {
    range: '61 – 90 วัน',
    severity: 'ความเสี่ยงสูงมาก',
    impact:
      'โอกาสผ่านการอนุมัติสินเชื่อรถยนต์หรือสินเชื่อรวมหนี้ถูกปฏิเสธเกือบทั้งหมด ต้องรีบเคลียร์ยอดค้างทันที',
  },
  {
    range: 'เกิน 90 วัน (NPL)',
    severity: 'สถานะ 20 (NPL)',
    impact:
      'ถูกบันทึกสถานะค้างชำระเกิน 90 วัน ประวัติจะคงอยู่ในระบบเครดิตบูโรนาน 36 เดือนนับจากวันที่ปิดบัญชีเรียบร้อย',
  },
];

const NCB_CODES = [
  {
    code: '10',
    meaning: 'ปกติ (ชำระตรงกำหนดทุกงวด)',
    carImpact: 'ดีที่สุด — ผ่านเกณฑ์ไฟแนนซ์ง่ายและได้อัตราดอกเบี้ยต่ำ',
  },
  {
    code: '11',
    meaning: 'ปิดบัญชีแล้ว (ชำระครบตามปกติ)',
    carImpact: 'ดีมาก — ภาระหนี้ DSR ลดลงทันทีในรอบรายงานถัดไป',
  },
  {
    code: '12',
    meaning: 'พักชำระหนี้ตามมาตรการช่วยเหลือ',
    carImpact: 'ไฟแนนซ์บางแห่งอาจขอตรวจสอบรายการเดินบัญชีเพิ่มเติม',
  },
  {
    code: '20',
    meaning: 'ค้างชำระเกิน 90 วัน (NPL)',
    carImpact: 'ไม่ผ่านเกณฑ์อนุมัติเกือบทุกสถาบันการเงิน',
  },
  {
    code: '30 / 31',
    meaning: 'อยู่ระหว่างกระบวนการกฎหมาย / ปรับโครงสร้างหนี้',
    carImpact: 'ขอสินเชื่อใหม่ได้ยากมากจนกว่าจะปิดบัญชีครบถ้วน',
  },
  {
    code: '40 / 42',
    meaning: 'ผ่อนชำระตามแผนปรับโครงสร้าง / โอนขายหนี้',
    carImpact: 'ต้องรอสร้างประวัติชำระดีหลังปิดบัญชี 12–36 เดือน',
  },
];

export const BureauTab: React.FC<BureauTabProps> = ({ debts, onNotify }) => {
  const [selectedDebtId, setSelectedDebtId] = useState<string>(() => debts[0]?.id ?? '');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedDebt = useMemo(
    () => debts.find((d) => d.id === selectedDebtId) || debts[0] || null,
    [debts, selectedDebtId]
  );

  const targetBank = selectedDebt ? selectedDebt.institution : 'ธนาคารเจ้าของบัตร';
  const targetName = selectedDebt ? selectedDebt.name : 'บัตรเครดิต/สินเชื่อ';
  const targetBal = selectedDebt ? fmtTHB(selectedDebt.balance) : '[ระบุยอดหนี้]';
  const targetApr = selectedDebt ? `${fmtNumber(selectedDebt.apr, 2)}%` : '[อัตราดอกเบี้ยเดิม]';

  const scripts = useMemo(
    () => [
      {
        id: 'retention',
        title: '1. ขอแปลงยอดคงค้างเป็นผ่อนดอกเบี้ยต่ำ (Retention Program)',
        body: `สวัสดีค่ะ/ครับ เป็นลูกค้าปัจจุบันของ ${targetBank} บัญชี ${targetName} ที่ชำระตรงเวลามาตลอด ตอนนี้มียอดคงค้างประมาณ ${targetBal} (ดอกเบี้ยปัจจุบัน ${targetApr}) อยากสอบถามว่าธนาคารมีโปรแกรมแปลงยอดคงค้างเป็นผ่อนชำระรายเดือนอัตราดอกเบี้ยพิเศษสำหรับลูกค้าประวัติดีไหมคะ/ครับ เพื่อจะได้วางแผนปิดยอดได้เร็วขึ้นโดยยังคงรักษาสถานะบูโรปกติค่ะ/ครับ`,
      },
      {
        id: 'consolidate',
        title: '2. เช็กแคมเปญสินเชื่อรวมหนี้สำหรับลูกค้าเดิม',
        body: `สวัสดีค่ะ/ครับ ปัจจุบันใช้ผลิตภัณฑ์ของ ${targetBank} และมีประวัติชำระปกติทุกงวด สนใจทำสินเชื่อรวมหนี้ (Debt Consolidation) แบบไม่ใช้หลักทรัพย์ค้ำประกัน วงเงินประมาณ ${targetBal} อยากรบกวนเช็กอัตราดอกเบี้ยพิเศษสำหรับลูกค้าเดิมและเกณฑ์ DSR เบื้องต้นก่อนยื่นเอกสารจริงค่ะ/ครับ`,
      },
      {
        id: 'waive_fee',
        title: '3. ขอยกเว้นค่าธรรมเนียมรายปี (Annual Fee Waiver)',
        body: `สวัสดีค่ะ/ครับ เห็นมียอดเรียกเก็บค่าธรรมเนียมรายปีของบัตร ${targetName} (${targetBank}) ในรอบบิลล่าสุด ปกติใช้งานและชำระตรงเวลามาตลอด รบกวนช่วยตรวจสอบสิทธิ์และทำเรื่องขอยกเว้นค่าธรรมเนียมรายปีให้หน่อยได้ไหมคะ/ครับ`,
      },
      {
        id: 'cash_card_rate',
        title: '4. ขอปรับลดดอกเบี้ยบัตรกดเงินสด / ปรับเป็นค่างวดคงที่',
        body: `สวัสดีค่ะ/ครับ ถือบัญชี ${targetName} กับ ${targetBank} ยอดคงค้าง ${targetBal} ดอกเบี้ย ${targetApr} ต่อปี ชำระตรงเวลาทุกงวด อยากสอบถามว่ามีโปรโมชันปรับลดอัตราดอกเบี้ย หรือเปลี่ยนยอดคงค้างเป็นผ่อนรายงวดแบบกำหนดระยะเวลาแน่นอน (Installment) โดยไม่เสียประวัติเครดิตบูโรไหมคะ/ครับ`,
      },
    ],
    [targetBank, targetName, targetBal, targetApr]
  );

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify('คัดลอกสคริปต์เจรจาเรียบร้อยแล้ว');
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      onNotify('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาลากคลุมข้อความเพื่อคัดลอก');
    }
  };

  return (
    <div className="space-y-8">
      {/* Reference Tables Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              ระยะเวลาค้างชำระ &amp; ผลกระทบต่อการกู้รถ
            </h2>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">ระยะเวลาค้าง</th>
                  <th className="py-3 pl-3 pr-5">ผลกระทบต่อ NCB &amp; สินเชื่อรถ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {OVERDUE_IMPACTS.map((row) => (
                  <tr key={row.range}>
                    <td className="py-3.5 pl-5 pr-3 align-top whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white num-tabular">
                        {row.range}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {row.severity}
                      </div>
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-slate-600 dark:text-slate-300 leading-relaxed">
                      {row.impact}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              รหัสสถานะเครดิตบูโร (NCB Status Codes)
            </h2>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">รหัส</th>
                  <th className="py-3 px-3">ความหมาย</th>
                  <th className="py-3 pl-3 pr-5">ผลต่อการกู้ซื้อรถ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {NCB_CODES.map((row) => (
                  <tr key={row.code}>
                    <td className="py-3 pl-5 pr-3 font-bold text-slate-900 dark:text-white num-tabular whitespace-nowrap">
                      {row.code}
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-200 font-medium">
                      {row.meaning}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-slate-600 dark:text-slate-400 leading-relaxed">
                      {row.carImpact}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Personalized Bank Negotiation Scripts */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              สคริปต์โทรเจรจาธนาคาร (เติมยอดหนี้จริงให้อัตโนมัติ)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              เลือกบัญชีหนี้ที่ต้องการเจรจา ระบบจะแทนชื่อธนาคาร ยอดหนี้ และดอกเบี้ยจริงให้พร้อมคัดลอกทันที
            </p>
          </div>

          {debts.length > 0 && (
            <select
              value={selectedDebt?.id ?? ''}
              onChange={(e) => setSelectedDebtId(e.target.value)}
              aria-label="เลือกบัญชีสำหรับเติมข้อมูลในสคริปต์"
              className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            >
              {debts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.institution}) — {fmtTHB(d.balance)} · {d.apr}%
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {scripts.map((script) => {
            const isCopied = copiedId === script.id;
            return (
              <div
                key={script.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {script.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleCopy(script.id, script.body)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          คัดลอกแล้ว
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          คัดลอก
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    "{script.body}"
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
