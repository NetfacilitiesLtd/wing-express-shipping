"use client";

import { useState } from "react";
import {
  Search,
  Receipt,
  Warehouse,
  ArrowLeft,
  Calculator,
  Plus,
  Trash2,
  Save,
  Loader2,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type StorageRecord = {
  id: string;
  tracking_number: string;
  customer_name: string;
  asset_name: string;
  storage_start_date: string;
  storage_location: string;
  status: string;
};

type AdditionalCharge = {
  id: string;
  description: string;
  amount: string;
};

export default function StorageChargesPage() {
  const [trackingNumber, setTrackingNumber] = useState("");
  const [storage, setStorage] = useState<StorageRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const [currency, setCurrency] = useState("USD");
  const [dailyRate, setDailyRate] = useState("0");
  const [freeDays, setFreeDays] = useState("0");
  const [demurrageEnabled, setDemurrageEnabled] = useState(true);

  const [charges, setCharges] = useState<AdditionalCharge[]>([]);
  const [paymentsTotal, setPaymentsTotal] = useState(0);

  const today = new Date();

  const calculateDays = () => {
    if (!storage) return 0;

    const start = new Date(`${storage.storage_start_date}T00:00:00`);
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    const difference = Math.floor(
      (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
    );

    return Math.max(0, difference);
  };

  const storageDays = calculateDays();

  const chargeableDays = Math.max(
    0,
    storageDays - Math.max(0, Number(freeDays) || 0)
  );

  const demurrage = demurrageEnabled
    ? chargeableDays * Math.max(0, Number(dailyRate) || 0)
    : 0;

  const additionalTotal = charges.reduce(
    (total, charge) =>
      total + Math.max(0, Number(charge.amount) || 0),
    0
  );

  const totalCharges = demurrage + additionalTotal;
  const outstandingBalance = Math.max(0, totalCharges - paymentsTotal);

  const formatMoney = (amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(amount);

  const searchStorage = async () => {
    if (!trackingNumber.trim()) {
      setMessage("Enter a storage tracking number.");
      return;
    }

    setLoading(true);
    setMessage("");
    setStorage(null);
    setCharges([]);
    setPaymentsTotal(0);

    const { data, error } = await supabase
      .from("storage_records")
      .select(
        "id, tracking_number, customer_name, asset_name, storage_start_date, storage_location, status"
      )
      .eq("tracking_number", trackingNumber.trim().toUpperCase())
      .maybeSingle();

    if (error || !data) {
      setMessage("Storage record not found. Check the tracking number.");
      setLoading(false);
      return;
    }

    setStorage(data);

    const { data: settings } = await supabase
      .from("storage_charge_settings")
      .select("*")
      .eq("storage_record_id", data.id)
      .maybeSingle();

    if (settings) {
      setCurrency(settings.currency);
      setDailyRate(String(settings.daily_demurrage_rate));
      setFreeDays(String(settings.free_storage_days));
      setDemurrageEnabled(settings.demurrage_enabled);
    } else {
      setCurrency("USD");
      setDailyRate("0");
      setFreeDays("0");
      setDemurrageEnabled(true);
    }

    const { data: additional } = await supabase
      .from("storage_additional_charges")
      .select("*")
      .eq("storage_record_id", data.id)
      .order("created_at", { ascending: true });

    setCharges(
      (additional || []).map((charge) => ({
        id: charge.id,
        description: charge.description,
        amount: String(charge.amount),
      }))
    );

    const { data: payments } = await supabase
      .from("storage_charge_payments")
      .select("amount")
      .eq("storage_record_id", data.id);

    setPaymentsTotal(
      (payments || []).reduce(
        (total, payment) => total + Number(payment.amount),
        0
      )
    );

    setLoading(false);
  };

  const addCharge = () => {
    setCharges([
      ...charges,
      {
        id: crypto.randomUUID(),
        description: "",
        amount: "0",
      },
    ]);
  };

  const updateCharge = (
    id: string,
    field: "description" | "amount",
    value: string
  ) => {
    setCharges((previous) =>
      previous.map((charge) =>
        charge.id === id ? { ...charge, [field]: value } : charge
      )
    );
  };

  const removeCharge = (id: string) => {
    setCharges((previous) =>
      previous.filter((charge) => charge.id !== id)
    );
  };

  const saveCharges = async () => {
    if (!storage) return;

    if (charges.some((charge) => !charge.description.trim())) {
      setMessage("Please enter a description for every additional charge.");
      return;
    }

    if (charges.some((charge) => !Number.isFinite(Number(charge.amount)) || Number(charge.amount) < 0)) {
      setMessage("Please enter valid non-negative amounts for all charges.");
      return;
    }

    if (charges.some((charge) => !Number.isFinite(Number(charge.amount) * 100))) {
      setMessage("One or more charge amounts are invalid.");
      return;
    }

    if (!Number.isFinite(Number(dailyRate)) || Number(dailyRate) < 0) {
      setMessage("Enter a valid daily demurrage rate.");
      return;
    }

    if (!Number.isInteger(Number(freeDays)) || Number(freeDays) < 0) {
      setMessage("Free storage days must be a whole number of zero or more.");
      return;
    }

    if (charges.some((charge) => charge.description.trim().length > 200)) {
      setMessage("Charge descriptions must be 200 characters or fewer.");
      return;
    }

    setSaving(true);
    setMessage("");

    const { error: settingsError } = await supabase
      .from("storage_charge_settings")
      .upsert(
        {
          storage_record_id: storage.id,
          currency,
          daily_demurrage_rate: Number(dailyRate),
          free_storage_days: Number(freeDays),
          demurrage_enabled: demurrageEnabled,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "storage_record_id" }
      );

    if (settingsError) {
      setMessage(settingsError.message);
      setSaving(false);
      return;
    }

    const { error: deleteError } = await supabase
      .from("storage_additional_charges")
      .delete()
      .eq("storage_record_id", storage.id);

    if (deleteError) {
      setMessage(deleteError.message);
      setSaving(false);
      return;
    }

    const validCharges = charges
      .filter((charge) => charge.description.trim())
      .map((charge) => ({
        storage_record_id: storage.id,
        description: charge.description.trim(),
        amount: Number(charge.amount),
        currency,
      }));

    if (validCharges.length > 0) {
      const { error: insertError } = await supabase
        .from("storage_additional_charges")
        .insert(validCharges);

      if (insertError) {
        setMessage(insertError.message);
        setSaving(false);
        return;
      }
    }

    setSaving(false);
    setMessage("Storage charges saved successfully.");
  };

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white px-6 py-6">
        <div className="mx-auto max-w-7xl">
          <a
            href="/admin/dashboard"
            className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-blue-700"
          >
            <ArrowLeft size={17} />
            Back to Dashboard
          </a>

          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <Receipt size={28} />
            </div>

            <div>
              <h1 className="text-3xl font-black">
                Storage Charges Management
              </h1>
              <p className="mt-1 text-slate-500">
                Manage demurrage, additional fees and storage balances.
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-7 px-6 py-10">
        <section className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <h2 className="mb-5 text-xl font-extrabold">
            Find Storage Record
          </h2>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && searchStorage()}
              placeholder="Enter storage tracking number"
              className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
            />

            <button
              onClick={searchStorage}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-7 py-3 font-bold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {loading ? <Loader2 className="animate-spin" /> : <Search size={19} />}
              Search
            </button>
          </div>

          {message && (
            <p className="mt-4 text-sm font-semibold text-blue-700">
              {message}
            </p>
          )}
        </section>

        {storage && (
          <>
            <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Tracking Number", storage.tracking_number],
                ["Customer", storage.customer_name],
                ["Asset", storage.asset_name],
                ["Storage Location", storage.storage_location],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <p className="text-xs font-bold uppercase text-slate-400">
                    {label}
                  </p>
                  <p className="mt-2 break-words font-extrabold">
                    {value || "Not specified"}
                  </p>
                </div>
              ))}
            </section>

            <section className="grid gap-7 lg:grid-cols-2">
              <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
                <h2 className="flex items-center gap-3 text-xl font-extrabold">
                  <Calculator className="text-blue-700" />
                  Demurrage Settings
                </h2>

                <div>
                  <label className="mb-2 block text-sm font-bold">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3"
                  >
                    <option value="USD">US Dollar (USD)</option>
                    <option value="EUR">Euro (EUR)</option>
                    <option value="GBP">British Pound (GBP)</option>
                    <option value="GHS">Ghanaian Cedi (GHS)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold">
                    Daily Demurrage Rate
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={dailyRate}
                    onChange={(e) => setDailyRate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold">
                    Free Storage Days
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={freeDays}
                    onChange={(e) => setFreeDays(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3"
                  />
                </div>

                <label className="flex items-center gap-3 font-semibold">
                  <input
                    type="checkbox"
                    checked={demurrageEnabled}
                    onChange={(e) => setDemurrageEnabled(e.target.checked)}
                    className="h-5 w-5"
                  />
                  Enable daily demurrage
                </label>

                <div className="rounded-xl bg-blue-50 p-5">
                  <p className="text-sm text-blue-700">
                    Storage duration: <strong>{storageDays} days</strong>
                  </p>
                  <p className="mt-1 text-sm text-blue-700">
                    Chargeable days: <strong>{chargeableDays} days</strong>
                  </p>
                  <p className="mt-3 text-2xl font-black text-blue-800">
                    {formatMoney(demurrage)}
                  </p>
                  <p className="text-xs text-blue-600">
                    Calculated demurrage
                  </p>
                </div>
              </div>

              <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-extrabold">
                    Additional Charges
                  </h2>

                  <button
                    onClick={addCharge}
                    className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white"
                  >
                    <Plus size={17} />
                    Add Charge
                  </button>
                </div>

                {charges.length === 0 && (
                  <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                    No additional charges added.
                  </p>
                )}

                {charges.map((charge) => (
                  <div
                    key={charge.id}
                    className="space-y-3 rounded-xl border border-slate-200 p-4"
                  >
                    <input
                      value={charge.description}
                      onChange={(e) =>
                        updateCharge(charge.id, "description", e.target.value)
                      }
                      placeholder="Charge description"
                      maxLength={200}
                      className="w-full rounded-lg border border-slate-200 px-3 py-3"
                    />

                    <div className="flex gap-3">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={charge.amount}
                        onChange={(e) =>
                          updateCharge(charge.id, "amount", e.target.value)
                        }
                        className="flex-1 rounded-lg border border-slate-200 px-3 py-3"
                      />

                      <button
                        onClick={() => removeCharge(charge.id)}
                        className="rounded-lg bg-red-50 px-4 text-red-600"
                      >
                        <Trash2 size={19} />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="rounded-xl bg-slate-50 p-5">
                  <p className="flex justify-between text-sm">
                    <span>Demurrage</span>
                    <strong>{formatMoney(demurrage)}</strong>
                  </p>

                  <p className="mt-3 flex justify-between text-sm">
                    <span>Additional Charges</span>
                    <strong>{formatMoney(additionalTotal)}</strong>
                  </p>

                  <div className="mt-4 border-t border-slate-200 pt-4">
                    <p className="text-sm font-bold text-slate-500">
                      Total Charges
                    </p>
                    <p className="mt-1 text-3xl font-black text-blue-700">
                      {formatMoney(totalCharges)}
                    </p>
                  </div>

                  <p className="mt-4 flex justify-between text-sm">
                    <span>Payments Recorded</span>
                    <strong>{formatMoney(paymentsTotal)}</strong>
                  </p>

                  <p className="mt-3 flex justify-between text-base font-black text-red-600">
                    <span>Outstanding Balance</span>
                    <span>{formatMoney(outstandingBalance)}</span>
                  </p>
                </div>
              </div>
            </section>

            <button
              onClick={saveCharges}
              disabled={saving}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-blue-700 px-6 py-4 text-lg font-extrabold text-white shadow-lg hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              {saving ? "Saving Charges..." : "Save Storage Charges"}
            </button>
            {message && (
  <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-center text-sm font-semibold text-blue-700">
    {message}
  </div>
)}
          </>
        )}
      </div>
    </main>
  );
}