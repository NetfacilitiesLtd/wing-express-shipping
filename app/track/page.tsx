"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ClipboardCheck,
  CirclePause,
  CheckCircle2,
  Clock3,
  Globe2,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  Truck,
  Plane,
  Ship,
  Warehouse,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useLanguage } from "../i18n/LanguageContext";
import { translations } from "../i18n/translations";
type Shipment = {
  id: string;
  tracking_number: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  sender_address: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  recipient_email: string | null;
  recipient_address: string | null;
  customer_address?: string | null;
origin?: string | null;
  origin_city: string;
  origin_country: string;
  destination_city: string;
  destination_country: string;
  current_location: string;
  status: string;
  shipment_type: string | null;
  shipping_method: string | null;
  package_description: string | null;
  package_weight: number | null;
  estimated_delivery: string | null;
  expected_release_date?: string | null;
  delivery_delay_reason?: string | null;
};

type TrackingEvent = {
  id: string;
  status: string;
  location: string;
  description: string | null;
  event_time: string;
};

type StorageCharges = {
  currency: string;
  daily_demurrage_rate: number;
  free_storage_days: number;
  demurrage_enabled: boolean;
  demurrage_amount: number;
  additional_charges: {
    description: string;
    amount: number;
  }[];
  total_charges: number;
  payments_recorded: number;
  outstanding_balance: number;
};

function TrackPageContent() {
  const { language } = useLanguage();
  const t = translations[language];

  const getTranslatedStatus = (status: string) => {
  switch (status.toLowerCase()) {
    case "pending":
      return t.pending;
    case "processing":
      return t.processing;
      case "under review":
  return t.underReview;
    case "awaiting shipment":
      return t.awaitingShipment;
    case "shipped":
      return t.shipped;
    case "in transit":
      return t.inTransit;
    case "picked up":
      return t.pickedUp;
    case "out for delivery":
      return t.outForDelivery;
    case "on hold":
      return t.onHold;
    case "delivered":
      return t.delivered;
    default:
      return status;
  }
};

  const searchParams = useSearchParams();

  const [trackingNumber, setTrackingNumber] = useState("");
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [updates, setUpdates] = useState<TrackingEvent[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
const [storageCharges, setStorageCharges] =
  useState<StorageCharges | null>(null);
  const searchShipment = async (trackingValue: string) => {
    const value = trackingValue.trim().toUpperCase();

    setError("");
    setShipment(null);
    setUpdates([]);

    if (!value) {
      setError(t.enterTrackingNumber);
      return;
    }

    setLoading(true);

    try {
      const { data: shipmentData, error: shipmentError } = await supabase
        .from("shipments")
        .select(
          `
            id,
            tracking_number,
            customer_name,
            customer_email,
            customer_phone,
            sender_address,
            recipient_name,
            recipient_phone,
            recipient_email,
            recipient_address,
            origin_city,
            origin_country,
            destination_city,
            destination_country,
            current_location,
            status,
            shipment_type,
            shipping_method,
            package_description,
            package_weight,
            estimated_delivery,
delivery_delay_reason
          `
        )
        .eq("tracking_number", value)
        .maybeSingle();

      if (shipmentError) {
        console.error(shipmentError);
        setError("Unable to search for the shipment right now.");
        return;
      }

            if (!shipmentData) {
        const { data: storageData, error: storageError } = await supabase
          .from("storage_records")
          .select("*")
          .eq("tracking_number", value)
          .maybeSingle();

        if (storageError) {
          console.error(storageError);
          setError("Unable to search for the tracking number right now.");
          return;
        }

        if (storageData) {
 const { data: chargeData, error: chargeError } = await supabase
  .rpc("get_public_storage_charges", {
    p_tracking_number: storageData.tracking_number,
  });

const settings = chargeData?.settings ?? null;
const additionalCharges = chargeData?.additional_charges ?? [];
const payments = chargeData?.payments ?? [];

console.log("STORAGE CHARGES RESULT:", {
  trackingNumber: storageData.tracking_number,
  chargeData,
  chargeError,
});
  const startDate = new Date(
  `${storageData.storage_start_date}T00:00:00`
);

const today = new Date();

const endDate = new Date(
  today.getFullYear(),
  today.getMonth(),
  today.getDate()
);

const storageDuration = Math.max(
  0,
  Math.floor(
    (endDate.getTime() - startDate.getTime()) /
      (1000 * 60 * 60 * 24)
  )
);

  const freeDays = Number(settings?.free_storage_days || 0);

  const chargeableDays = Math.max(
    0,
    storageDuration - freeDays
  );

  const dailyRate = Number(settings?.daily_demurrage_rate || 0);

  const demurrageAmount =
    settings?.demurrage_enabled
      ? chargeableDays * dailyRate
      : 0;

  const extraCharges = (additionalCharges || []).map(
  (charge: { description: string; amount: number | string }) => ({
    description: charge.description,
    amount: Number(charge.amount),
  })
);

const additionalTotal = extraCharges.reduce(
  (sum: number, charge: { amount: number }) => sum + charge.amount,
  0
);

 const paymentsTotal = (payments || []).reduce(
  (sum: number, payment: { amount: number | string }) =>
    sum + Number(payment.amount),
  0
);

  const totalCharges = demurrageAmount + additionalTotal;

  const currency = settings?.currency || "USD";

  const storageCharges: StorageCharges = {
    currency,
    daily_demurrage_rate: dailyRate,
    free_storage_days: freeDays,
    demurrage_enabled: settings?.demurrage_enabled ?? false,
    demurrage_amount: demurrageAmount,
    additional_charges: extraCharges,
    total_charges: totalCharges,
    payments_recorded: paymentsTotal,
    outstanding_balance: Math.max(0, totalCharges - paymentsTotal),
  };

  setStorageCharges(storageCharges);

  setShipment({
    ...storageData,
    current_location: storageData.storage_location,
    status: storageData.status,
    shipment_type: "Storage",
    package_description:
      storageData.asset_description || storageData.asset_name,
    origin_city: "",
    origin_country: "",
    destination_city: "",
    destination_country: "",
  } as any);

  setUpdates([
    {
      id: storageData.id,
      status: storageData.status,
      location: storageData.storage_location,
      description: `Asset securely stored: ${storageData.asset_name}`,
      event_time: storageData.storage_start_date,
    } as any,
  ]);

  return;
}
        setError(
          "We could not find a shipment with that tracking number. Please check the number and try again."
        );
        return;
      }

      setShipment(shipmentData);

      const { data: trackingData, error: trackingError } = await supabase
        .from("tracking_events")
        .select(
          `
            id,
            status,
            location,
            description,
            event_time
          `
        )
        .eq("shipment_id", shipmentData.id)
        .order("event_time", { ascending: false });

      if (trackingError) {
        console.error(trackingError);
        setUpdates([]);
      } else {
        setUpdates(trackingData || []);
      }
    } catch (err) {
      console.error(err);
      setError("Something went wrong while tracking the shipment.");
    } finally {
      setLoading(false);
    }
  };

  const handleTrack = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await searchShipment(trackingNumber);
  };

  useEffect(() => {
    const numberFromUrl = searchParams.get("number");

    if (numberFromUrl) {
      setTrackingNumber(numberFromUrl.toUpperCase());
      searchShipment(numberFromUrl);
    }
  }, [searchParams]);

  const formatDate = (date: string | null) => {
    if (!date) return "Not available";

    return new Date(`${date}T00:00:00`).toLocaleDateString(language, {
  month: "long",
  day: "numeric",
  year: "numeric",
});
  };

  const formatEventDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatEventTime = (date: string) => {
    return new Date(date).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const getShipmentIcon = () => {
    const status = shipment?.status?.toLowerCase() || "";
    const type = shipment?.shipment_type?.toLowerCase() || "";

    if (status === "out for delivery") return Truck;

if (type.includes("air")) return Plane;
if (type.includes("sea")) return Ship;
if (type.includes("road")) return Truck;

return Package;
  };

  const getCurrentLocationIcon = () => {
    const status = shipment?.status?.toLowerCase() || "";

    if (
      status === "pending" ||
      status === "processing" ||
      status === "picked up"
    ) {
      return Warehouse;
    }

    if (
  status.includes("transit") ||
  status.includes("shipped")
) {
  return getShipmentIcon();
}

    if (status === "out for delivery") return Truck;

    return Warehouse;
  };

  const getTrackingStatusIcon = (status: string) => {
    const currentStatus = status.toLowerCase();
if (currentStatus.includes("under review")) return ClipboardCheck;
    if (currentStatus.includes("processing")) return Package;
    if (currentStatus.includes("storage facility")) return Warehouse;
    if (currentStatus.includes("awaiting")) return Clock3;

    if (
      currentStatus.includes("shipped") ||
      currentStatus.includes("transit")
    ) {
      return getShipmentIcon();
    }

    if (currentStatus.includes("out for delivery")) return Truck;
    if (currentStatus.includes("on hold")) return CirclePause;
    if (currentStatus.includes("delivered")) return CheckCircle2;

    return CheckCircle2;
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 lg:px-8">
          <a href="/" className="flex items-center">
            <img
              src="/images/wing-express-logistics-logo.png"
              alt="Wing Express"
              className="h-24 w-auto object-contain"
            />
          </a>

          <a
            href="/"
            className="hidden text-sm font-bold text-slate-600 transition hover:text-blue-700 sm:block"
          >
            {t.backToWebsite}
          </a>
        </div>
      </header>

      {/* Hero */}
      <section
        className="relative overflow-hidden px-6 py-16 text-white lg:py-20"
        style={{
          backgroundImage:
            "linear-gradient(rgba(5, 20, 60, 0.62), rgba(5, 20, 60, 0.62)), url('/images/tracking-hero.jpg')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="mx-auto max-w-4xl text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
            <Package className="h-7 w-7" />
          </div>

          <h1 className="mt-6 text-4xl font-black tracking-tight sm:text-5xl">
            {t.trackYourShipment}
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-blue-100 sm:text-lg">
            {t.trackingDescription}
          </p>

          {/* Search */}
          <form
            onSubmit={handleTrack}
            className="mx-auto mt-9 max-w-2xl rounded-2xl bg-white p-2 shadow-2xl"
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                <input
                  type="text"
                  value={trackingNumber}
                  onChange={(event) =>
                    setTrackingNumber(event.target.value.toUpperCase())
                  }
                  placeholder={t.enterTrackingNumber}
                  className="w-full rounded-xl border border-transparent bg-slate-50 py-4 pl-12 pr-4 text-sm font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-7 py-4 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? t.searching : t.trackShipment}
                {!loading && <ArrowRight className="h-5 w-5" />}
              </button>
            </div>
          </form>

          <p className="mt-4 text-xs text-blue-200">
            {t.sampleTrackingNumber}{" "}
            <span className="font-bold text-white">WEX-2026-000123</span>
          </p>
        </div>
      </section>

      {/* Error */}
      {error && (
        <div className="mx-auto max-w-4xl px-6 pt-8 lg:px-8">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-700">
            {error}
          </div>
        </div>
      )}

      {/* Results */}
      {shipment && (
        <section className="mx-auto max-w-6xl px-6 py-10 lg:px-8">
          {/* Shipment Summary */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Tracking Number
                  </p>

                  <h2 className="mt-2 text-2xl font-black tracking-wide text-blue-700">
                    {shipment.tracking_number}
                  </h2>
                </div>

                <div className="inline-flex w-fit items-center gap-2 rounded-full bg-blue-100 px-4 py-2 text-sm font-bold text-blue-700">
                  <span className="h-2 w-2 rounded-full bg-blue-600" />
                  {getTranslatedStatus(shipment.status)}
                </div>
              </div>
            </div>

            <div className="grid gap-6 p-6 sm:grid-cols-3 sm:p-8">
              {/* Origin */}
<div>
  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
    {t.origin}
  </p>

  <div className="mt-2 flex items-center gap-2">
    <MapPin className="h-5 w-5 text-blue-600" />

    <p className="font-bold text-slate-900">
      {shipment.shipment_type === "Storage"
        ? shipment.customer_address || shipment.origin || "Customer Address"
        : `${shipment.origin_city || ""}, ${shipment.origin_country || ""}`}
    </p>
  </div>
</div>

              {/* Current Location */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  {t.currentLocation}
                </p>

                <div className="mt-2 flex items-center gap-2">
                  {(() => {
                    const LocationIcon = getCurrentLocationIcon();

                    return (
                      <LocationIcon className="h-5 w-5 text-blue-600" />
                    );
                  })()}

                  <p className="font-bold text-slate-900">
                    {shipment.status.toLowerCase() === "pending"
                      ? `${shipment.origin_city} Sorting Facility`
                      : shipment.current_location}
                  </p>
                </div>
              </div>

              {/* Destination */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  {t.destination}
                </p>

                <div className="mt-2 flex items-center gap-2">
                  <Globe2 className="h-5 w-5 text-blue-600" />

                  <p className="font-bold text-slate-900">
  {shipment.shipment_type === "Storage"
    ? shipment.current_location
    : `${shipment.destination_city}, ${shipment.destination_country}`}
</p>
                </div>
              </div>

              {/* Shipment Type */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  {t.shipmentType}
                </p>

                <div className="mt-2 flex items-center gap-2">
                  {(() => {
                    const ShipmentIcon = getShipmentIcon();

                    return (
                      <ShipmentIcon className="h-5 w-5 text-blue-600" />
                    );
                  })()}

                  <p className="font-bold text-slate-900">
                    {shipment.shipment_type || "Not specified"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Shipment Information */}
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100">
                <Package className="h-6 w-6 text-blue-700" />
              </div>

              <div>
                <h3 className="text-xl font-black text-slate-950">
                  {t.shipmentInformation}
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  {t.packageDeliveryDetails}
                </p>
              </div>
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {/* Sender */}
<div>
  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
    Sender Information
  </p>

  <p className="mt-2 font-bold text-slate-900">
    {shipment.customer_name || "Not specified"}
  </p>

  <p className="mt-1 text-sm text-slate-600">
    {shipment.customer_phone || "Not specified"}
  </p>

  <p className="mt-1 text-sm text-slate-600">
    {shipment.customer_email || "Not specified"}
  </p>

  <p className="mt-1 text-sm text-slate-600">
    {shipment.sender_address || "Not specified"}
  </p>
</div>
              {/* Recipient */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                 {t.recipientName}
                </p>

                <p className="mt-2 font-bold text-slate-900">
                  {shipment.shipment_type === "Storage"
  ? shipment.customer_name || "Not specified"
  : shipment.recipient_name || "Not specified"}
                </p>
                <p className="mt-1 text-sm text-slate-600">
  {shipment.shipment_type === "Storage"
    ? shipment.customer_phone || "Not specified"
    : shipment.recipient_phone || "Not specified"}
</p>

<p className="mt-1 text-sm text-slate-600">
  {shipment.shipment_type === "Storage"
    ? shipment.customer_email || "Not specified"
    : shipment.recipient_email || "Not specified"}
</p>

<p className="mt-1 text-sm text-slate-600">
  {shipment.shipment_type === "Storage"
    ? shipment.customer_address || "Not specified"
    : shipment.recipient_address || "Not specified"}
</p>
              </div>

              {/* Package Description */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  {t.packageType}
                </p>

                <p className="mt-2 font-bold text-slate-900">
                  {shipment.shipment_type === "Storage"
  ? shipment.package_description || "Asset description not provided"
  : shipment.package_description || "Not specified"}
                </p>
              </div>

              {/* Weight */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  {t.weight}
                </p>

                <p className="mt-2 font-bold text-slate-900">
                  {shipment.package_weight
                    ? `${shipment.package_weight} kg`
                    : "Not specified"}
                </p>
              </div>

              {/* Shipping Method */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  {t.shippingMethod}
                </p>

                <p className="mt-2 font-bold text-slate-900">
                  {shipment.shipping_method ||
                    shipment.shipment_type ||
                    "Not specified"}
                </p>
              </div>

              {/* Route */}
              <div className="sm:col-span-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  {t.shippingRoute}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <span className="font-bold text-slate-900">
                    {shipment.shipment_type === "Storage"
  ? "Storage Facility"
  : `${shipment.origin_city}, ${shipment.origin_country}`}
                  </span>

                  <ArrowRight className="h-4 w-4 text-blue-600" />

                  <span className="font-bold text-slate-900">
                    {shipment.shipment_type === "Storage"
  ? "Secure Asset Storage"
  : `${shipment.destination_city}, ${shipment.destination_country}`}
                  </span>
                </div>
              </div>
            </div>
          </div>
{/* Storage Charges Summary */}
{shipment.shipment_type === "Storage" && storageCharges && (
  <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
    <div className="mb-6">
      <h3 className="text-xl font-black text-slate-900">
        Storage Charges & Payment Summary
      </h3>
      <p className="mt-1 text-sm text-slate-500">
        Current charges associated with your stored asset.
      </p>
    </div>

    <div className="space-y-4">
      <div className="flex justify-between gap-4">
        <span className="text-slate-600">Daily Demurrage Rate</span>
        <strong>
          {storageCharges.currency} {storageCharges.daily_demurrage_rate.toFixed(2)}
        </strong>
      </div>

      <div className="flex justify-between gap-4">
        <span className="text-slate-600">Free Storage Days</span>
        <strong>{storageCharges.free_storage_days} days</strong>
      </div>

      <div className="flex justify-between gap-4">
        <span className="text-slate-600">Calculated Demurrage</span>
        <strong>
          {storageCharges.currency} {storageCharges.demurrage_amount.toFixed(2)}
        </strong>
      </div>

      <div className="border-t border-slate-200 pt-4">
        <h4 className="mb-3 font-bold text-slate-800">
          Additional Charges
        </h4>

        {storageCharges.additional_charges.length > 0 ? (
          storageCharges.additional_charges.map((charge, index) => (
            <div key={index} className="mb-2 flex justify-between gap-4">
              <span className="text-slate-600">{charge.description}</span>
              <strong>
                {storageCharges.currency} {charge.amount.toFixed(2)}
              </strong>
            </div>
          ))
        ) : (
          <p className="text-sm text-slate-500">
            No additional charges.
          </p>
        )}
      </div>

      <div className="border-t border-slate-200 pt-4">
        <div className="flex justify-between text-lg font-black">
          <span>Total Charges</span>
          <span>
            {storageCharges.currency} {storageCharges.total_charges.toFixed(2)}
          </span>
        </div>

        <div className="mt-4 flex justify-between">
          <span className="text-slate-600">Payments Recorded</span>
          <strong>
            {storageCharges.currency} {storageCharges.payments_recorded.toFixed(2)}
          </strong>
        </div>

        <div className="mt-4 flex justify-between text-lg font-black text-red-600">
          <span>Outstanding Balance</span>
          <span>
            {storageCharges.currency} {storageCharges.outstanding_balance.toFixed(2)}
          </span>
        </div>
      </div>
    </div>

    <p className="mt-5 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
      Please contact Wing Express Shipping for payment information and assistance.
    </p>
    <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
  <p className="text-sm font-bold text-amber-900">
    Important: Daily Demurrage
  </p>
  <p className="mt-1 text-sm leading-6 text-amber-800">
    Daily demurrage continues to accrue for every chargeable day
    that your asset remains in storage. Your outstanding balance
    will increase accordingly until the asset is released.
  </p>
</div>
  </div>
)}
          {/* Estimated Delivery / Expected Release Date */}
<div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50 p-6">
  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex items-center gap-4">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white">
        <Clock3 className="h-5 w-5 text-blue-700" />
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-blue-600">
          {shipment.shipment_type === "Storage"
            ? t.expectedReleaseDate
            : t.estimatedDelivery}
        </p>

        <p className="mt-1 font-black text-slate-900">
          {shipment.shipment_type === "Storage"
            ? shipment.expected_release_date
              ? formatDate(shipment.expected_release_date)
              : t.notSpecified
            : formatDate(shipment.estimated_delivery)}
        </p>
      </div>
    </div>

{shipment.shipment_type !== "Storage" &&
  shipment.delivery_delay_reason && (
    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <p className="text-sm font-bold text-amber-900">
        {t.deliveryDelayNotice}
      </p>
      <p className="mt-1 text-sm leading-6 text-amber-800">
        {shipment.delivery_delay_reason}
      </p>
    </div>
  )}
    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
      <CheckCircle2 className="h-5 w-5" />
      {shipment.shipment_type === "Storage"
  ? t.storageStatusUpdated
  : t.shipmentStatusUpdated}
    </div>
  </div>
</div>

              

          {/* Tracking Timeline */}
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div>
              <h3 className="text-xl font-black text-slate-950">
                {t.trackingHistory}
              </h3>

              <p className="mt-1 text-sm text-slate-500">
               {t.latestUpdates}
              </p>
            </div>

            {updates.length > 0 ? (
              <div className="mt-8">
                {updates.map((update, index) => (
                  <div
                    key={update.id}
                    className="relative flex gap-5 pb-9 last:pb-0"
                  >
                    {index !== updates.length - 1 && (
                      <div className="absolute left-[15px] top-8 h-full w-0.5 bg-blue-100" />
                    )}

                    <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-700 text-white shadow-sm">
                      {(() => {
                        const StatusIcon = getTrackingStatusIcon(
                          update.status
                        );

                        return <StatusIcon className="h-4 w-4" />;
                      })()}
                    </div>

                    <div className="flex-1">
                      <div className="flex flex-col justify-between gap-2 sm:flex-row">
                        <div>
                          <h4 className="font-black text-slate-900">
                            {update.location}
                          </h4>

                          <p className="mt-1 text-sm font-bold text-blue-700">
                           {getTranslatedStatus(update.status)}
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="text-xs font-semibold text-slate-500">
                            {formatEventDate(update.event_time)}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {formatEventTime(update.event_time)}
                          </p>
                        </div>
                      </div>

                      <p className="mt-3 text-sm leading-6 text-slate-500">
                        {update.description ||
                          "Shipment tracking information updated."}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-8 rounded-xl bg-slate-50 p-6 text-center">
                <p className="text-sm font-semibold text-slate-500">
                  No tracking updates have been added yet.
                </p>
              </div>
            )}
          </div>

          {/* Security Notice */}
          <div className="mt-6 flex gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />

            <div>
              <p className="text-sm font-bold text-slate-900">
                {t.secureShipmentTracking}
              </p>

              <p className="mt-1 text-xs leading-5 text-slate-500">
                Shipment information is securely managed by Wing Express and
                updated by our logistics team.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
<footer className="bg-slate-950 text-white">
  <div className="h-1 bg-blue-700" />

  <div className="mx-auto max-w-7xl px-6 py-12 lg:px-8">
    <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-3">

      {/* Company */}
      <div>
        <div className="flex items-center">
          <img
            src="/images/wing-express-logistics-logo.png"
            alt="Wing Express Logistics"
            className="h-20 w-auto object-contain"
          />
        </div>

        <p className="mt-5 max-w-sm text-sm leading-6 text-slate-300">
          Reliable logistics. Wherever you need to go.
        </p>
      </div>

      {/* Quick Links */}
      <div>
        <h3 className="text-lg font-bold text-white">
          Quick Links
        </h3>

        <div className="mt-5 space-y-4">
          <a
            href="/"
            className="block text-sm text-slate-300 transition hover:text-white"
          >
            Home
          </a>

          <a
            href="/#services"
            className="block text-sm text-slate-300 transition hover:text-white"
          >
            Services
          </a>

          <a
            href="/track"
            className="block text-sm text-slate-300 transition hover:text-white"
          >
            Track Shipment
          </a>

          <a
            href="/#contact"
            className="block text-sm text-slate-300 transition hover:text-white"
          >
            Contact Us
          </a>
        </div>
      </div>

      {/* Contact Us */}
      <div>
        <h3 className="text-lg font-bold text-white">
          Contact Us
        </h3>

        <div className="mt-5 space-y-4 text-sm text-slate-300">
  <p>
    Email: info@wingxpresslogistics.com
  </p>

  <p>
    Phone: +44 73 554 53466
  </p>

  <p className="leading-6">
    88-90 Chorlton Rd, Old Trafford, Stretford,
    Manchester M15 4AN, United Kingdom
  </p>
</div>
      </div>
    </div>

    {/* Copyright */}
    <div className="mt-10 border-t border-slate-800 pt-6 text-center">
      <p className="text-sm text-slate-400">
        © {new Date().getFullYear()} Wing Express Logistics. All rights reserved.
      </p>
    </div>
  </div>
</footer>
    </main>
  );
}
function LoadingFallback() {
  const { language } = useLanguage();
  const t = translations[language];

  return <div>{t.loading}</div>;
}
export default function TrackPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <TrackPageContent />
    </Suspense>
  );
}