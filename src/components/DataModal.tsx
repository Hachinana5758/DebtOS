import React, { useRef } from 'react';
import { Download, RotateCcw, Trash2, Upload, X } from 'lucide-react';

interface DataModalProps {
  open: boolean;
  isCloudSignedIn: boolean;
  onClose: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onClearToZero: () => void;
  onResetSample: () => void;
}

export const DataModal: React.FC<DataModalProps> = ({
  open,
  isCloudSignedIn,
  onClose,
  onExportJson,
  onImportJson,
  onClearToZero,
  onResetSample,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="data-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              จัดการและสำรองข้อมูล
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isCloudSignedIn
                ? 'ข้อมูลซิงค์อัตโนมัติบนคลาวด์ Firebase แล้ว'
                : 'รองรับการนำเข้าไฟล์ JSON จาก DEBT OS รุ่นเดิมทันที'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <button
            type="button"
            onClick={() => {
              onExportJson();
              onClose();
            }}
            className="w-full flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <Download className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">
                  ส่งออกไฟล์สำรอง (Export JSON)
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  ดาวน์โหลดบัญชีหนี้ ประวัติ และแผนรถทั้งหมดเก็บไว้
                </div>
              </div>
            </div>
          </button>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportJson(file);
                onClose();
              }
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <Upload className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">
                  นำเข้าไฟล์ JSON (Import Backup)
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  นำเข้าไฟล์จาก debtbyeve.vercel.app หรือสำรองเดิมได้ทันที
                </div>
              </div>
            </div>
          </button>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onResetSample();
                onClose();
              }}
              className="w-full flex items-center gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left transition-colors"
            >
              <RotateCcw className="w-4 h-4 text-slate-500 shrink-0" />
              <div>
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  รีเซ็ตกลับข้อมูลตัวอย่างเริ่มต้น (฿900,000)
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClearToZero();
                onClose();
              }}
              className="w-full flex items-center gap-3 p-3 rounded-lg border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left transition-colors"
            >
              <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <div>
                <div className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  ล้างข้อมูลเป็น 0 ทั้งหมด (เริ่มกรอกหนี้ของคุณเอง)
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
