"use client";

import { useState } from "react";
import { AlertTriangle, Mic, MicOff, Upload, WifiOff, X } from "lucide-react";
import { parseVoiceExpenseText } from "@/lib/finance";
import { getPaymentChannel } from "@/lib/occupations";
import type {
  Category,
  FamilyMember,
  OccupationId,
  PaymentMethod,
  Transaction,
  TransactionScope,
  TransactionType,
  Wallet,
} from "@/lib/types";

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  occupation: OccupationId;
  wallets: Wallet[];
  categories: Category[];
  familyMembers: FamilyMember[];
  editingTx: Transaction | null;
  defaultType?: TransactionType;
  isOfflineMode: boolean;
  onQueueOffline: (item: Record<string, unknown>) => void;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  "Cash",
  "UPI",
  "Debit Card",
  "Credit Card",
  "Bank Transfer",
];

export default function TransactionModal(props: TransactionModalProps) {
  if (!props.open) return null;
  const modalKey = props.editingTx?.id || `new-${props.defaultType || "expense"}`;
  return <TransactionModalInner key={modalKey} {...props} />;
}

function TransactionModalInner({
  onClose,
  onSaved,
  occupation,
  wallets,
  categories,
  familyMembers,
  editingTx,
  defaultType = "expense",
  isOfflineMode,
  onQueueOffline,
}: TransactionModalProps) {
  const defWallet = wallets.find((w) => w.is_default === 1) || wallets[0];
  const initialType: TransactionType = editingTx ? editingTx.type : defaultType;
  const matchingInitialCats = categories.filter((c) => c.type === initialType);

  const [type, setType] = useState<TransactionType>(initialType);
  const [title, setTitle] = useState(editingTx?.title || "");
  const [amount, setAmount] = useState(editingTx ? String(editingTx.amount) : "");
  const [categoryName, setCategoryName] = useState(
    editingTx?.category_name ||
      matchingInitialCats[0]?.name ||
      (initialType === "income" ? "Other Income" : "Food")
  );
  const [date, setDate] = useState(() => editingTx?.date || new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    editingTx?.payment_method || (defWallet?.payment_channel === "cash" ? "Cash" : "UPI")
  );
  const [walletId, setWalletId] = useState(editingTx?.wallet_id || defWallet?.id || "");
  const [notes, setNotes] = useState(editingTx?.notes || "");
  const [scope, setScope] = useState<TransactionScope>(
    editingTx?.scope ||
      (occupation === "business" ? "business" : occupation === "family" ? "family" : "personal")
  );
  const [memberName, setMemberName] = useState(
    editingTx?.member_name || familyMembers[0]?.member_name || ""
  );
  const [projectName, setProjectName] = useState(editingTx?.project_name || "");
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(
    editingTx?.receipt_data_url || null
  );

  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [duplicatePrompt, setDuplicatePrompt] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const filteredCategories = categories.filter((c) => c.type === type);

  function handleTypeSwitch(nextType: TransactionType) {
    setType(nextType);
    const matching = categories.filter((c) => c.type === nextType);
    if (!matching.some((c) => c.name === categoryName)) {
      setCategoryName(matching[0]?.name || (nextType === "income" ? "Other Income" : "Others"));
    }
  }

  function handleMethodChange(method: PaymentMethod) {
    setPaymentMethod(method);
    const channel = getPaymentChannel(method);
    const matchingWallet = wallets.find((w) => w.payment_channel === channel);
    if (matchingWallet) setWalletId(matchingWallet.id);
  }

  function handleReceiptUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setError("Receipt image must be under 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setReceiptDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function triggerVoiceEntry() {
    type SpeechRecCtor = new () => {
      lang: string;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (!Rec) {
      setVoiceNote(
        "Browser voice mic unavailable here — type a natural phrase in Title like 'Spent 280 on food via Cash' and click Auto-Fill."
      );
      return;
    }

    const rec = new Rec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    setListening(true);
    setVoiceNote("Listening... say e.g. 'Spent 350 on food via UPI'");

    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      const parsed = parseVoiceExpenseText(transcript);
      setTitle(parsed.title);
      if (parsed.amount) setAmount(parsed.amount);
      handleTypeSwitch(parsed.type);
      handleMethodChange(parsed.payment_method);
      const matchedCat = categories.find(
        (c) => c.name.toLowerCase() === parsed.categoryHint.toLowerCase()
      );
      if (matchedCat) setCategoryName(matchedCat.name);
      setVoiceNote(`Heard: "${transcript}"`);
      setListening(false);
    };

    rec.onerror = () => {
      setListening(false);
      setVoiceNote("Could not capture audio. Try again or type the transaction details.");
    };

    rec.onend = () => setListening(false);
    rec.start();
  }

  function parseTypedVoicePhrase() {
    if (!title.trim()) return;
    const parsed = parseVoiceExpenseText(title);
    if (parsed.amount) setAmount(parsed.amount);
    handleTypeSwitch(parsed.type);
    handleMethodChange(parsed.payment_method);
    const matchedCat = categories.find(
      (c) => c.name.toLowerCase() === parsed.categoryHint.toLowerCase()
    );
    if (matchedCat) setCategoryName(matchedCat.name);
    setVoiceNote("Parsed natural language details automatically.");
  }

  async function submitTransaction(allowDuplicate = false) {
    setError("");
    const numAmount = Number(amount);
    if (!title.trim() || !Number.isFinite(numAmount) || numAmount <= 0 || !walletId) {
      setError("Please enter a valid title, positive amount, and wallet.");
      return;
    }

    // Offline Cash Queue support
    if (!editingTx && isOfflineMode) {
      if (paymentMethod !== "Cash") {
        setError("You are currently offline. Only Cash transactions can be queued offline.");
        return;
      }
      onQueueOffline({
        localId: crypto.randomUUID(),
        title: title.trim(),
        amount: numAmount,
        type,
        category_name: categoryName || "Others",
        date,
        payment_method: "Cash",
        wallet_id: walletId,
        notes,
        scope,
        member_name: memberName || null,
        project_name: projectName || null,
        receipt_data_url: receiptDataUrl,
      });
      onClose();
      return;
    }

    setSaving(true);
    try {
      const url = editingTx ? `/api/transactions/${editingTx.id}` : "/api/transactions";
      const method = editingTx ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          amount: numAmount,
          type,
          category_name: categoryName || "Others",
          date,
          payment_method: paymentMethod,
          wallet_id: walletId,
          notes,
          scope,
          member_name: memberName || null,
          project_name: projectName || null,
          receipt_data_url: receiptDataUrl,
          allowDuplicate,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.duplicateWarning) {
        setDuplicatePrompt(true);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Failed to save transaction.");
        return;
      }
      await onSaved();
      onClose();
    } catch {
      setError("Network error while saving transaction.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {editingTx ? "Edit Transaction" : "New Transaction"}
            </h2>
            <p className="text-xs text-slate-500">
              Separates Cash & Online wallets automatically
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!editingTx && (
              <button
                type="button"
                onClick={triggerVoiceEntry}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  listening
                    ? "bg-rose-100 text-rose-700"
                    : "bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300"
                }`}
              >
                {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {listening ? "Listening..." : "Voice Entry"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {isOfflineMode && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
            <WifiOff className="h-4 w-4 shrink-0" />
            Offline Mode: Cash transactions are saved locally and auto-synced when online returns.
          </div>
        )}

        {voiceNote && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs text-blue-800">
            <span>{voiceNote}</span>
            <button
              type="button"
              onClick={parseTypedVoicePhrase}
              className="shrink-0 rounded-md bg-blue-600 px-2.5 py-1 font-semibold text-white"
            >
              Auto-Fill
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        {duplicatePrompt && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">Possible Duplicate Transaction Detected</p>
                <p className="mt-1 text-xs">
                  A transaction with the same title, amount, and date already exists. Do you still
                  want to record this entry?
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => submitTransaction(true)}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Save Anyway
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuplicatePrompt(false)}
                    className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900"
                  >
                    Review
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="mt-5 space-y-4">
          {/* Type Switch */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => handleTypeSwitch("expense")}
              className={`rounded-lg py-2 text-sm font-semibold transition-all ${
                type === "expense"
                  ? "bg-white text-rose-600 shadow-xs dark:bg-slate-900"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch("income")}
              className={`rounded-lg py-2 text-sm font-semibold transition-all ${
                type === "income"
                  ? "bg-white text-emerald-600 shadow-xs dark:bg-slate-900"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Income
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Transaction Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  type === "income" ? "e.g. Monthly Salary, Client Payment" : "e.g. Grocery Mart, Lunch"
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Amount
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Category
              </label>
              <select
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
                {!filteredCategories.some((c) => c.name === categoryName) && categoryName && (
                  <option value={categoryName}>{categoryName}</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Payment Method ({getPaymentChannel(paymentMethod).toUpperCase()})
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => handleMethodChange(e.target.value as PaymentMethod)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Wallet
              </label>
              <select
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.payment_channel === "cash" ? "Cash" : "Online"} · {w.scope})
                  </option>
                ))}
              </select>
            </div>

            {(occupation === "business" || occupation === "freelancer") && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Record Scope
                  </label>
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value as TransactionScope)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="business">Business</option>
                    <option value="personal">Personal (Separate)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {occupation === "freelancer" ? "Client / Project" : "Customer / Supplier"}
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="Optional project or party name"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </>
            )}

            {occupation === "family" && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Family Member
                </label>
                <select
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Shared / Household</option>
                  {familyMembers.map((m) => (
                    <option key={m.id} value={m.member_name}>
                      {m.member_name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional memo or reference..."
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Receipt Image (Optional)
              </label>
              <div className="mt-1 flex items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
                  <Upload className="h-4 w-4" />
                  Upload Receipt
                  <input type="file" accept="image/*" onChange={handleReceiptUpload} className="hidden" />
                </label>
                {receiptDataUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={receiptDataUrl}
                      alt="Receipt preview"
                      className="h-10 w-10 rounded-lg object-cover border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => setReceiptDataUrl(null)}
                      className="text-xs font-medium text-rose-600"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitTransaction(false)}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? "Saving..." : editingTx ? "Save Changes" : `Add ${type === "income" ? "Income" : "Expense"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
