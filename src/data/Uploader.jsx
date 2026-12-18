import { useState } from "react";
import { isFuture, isPast, isToday } from "date-fns";
import toast from "react-hot-toast";
import styled from "styled-components";
import supabase, { supabaseUrl } from "../services/supabase";
import Button from "../ui/Button";
import { subtractDates } from "../utils/helpers";

import { bookings } from "./data-bookings";
import { cabins } from "./data-cabins";
import { guests } from "./data-guests";

const StyleUploader = styled.div`
  margin-top: auto;
  background-color: var(--color-grey-0);
  padding: 8px;
  border-radius: 5px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Hint = styled.p`
  font-size: 1.1rem;
  color: var(--color-grey-500);
`;

const IMAGE_POOL = [1, 2, 3, 4, 5, 6, 7, 8].map(
  (n) => `${supabaseUrl}/storage/v1/object/public/cabin-images/cabin-00${n}.jpg`
);

function assertOk(error, label) {
  if (error) throw new Error(`${label} : ${error.message}`);
}

// ---------------------------------------------------------------------------
// Suppression
// ---------------------------------------------------------------------------
async function deleteBookings() {
  const { error } = await supabase.from("bookings").delete().gt("id", 0);
  assertOk(error, "Suppression des réservations");
}

async function deleteGuests() {
  const { error } = await supabase.from("guests").delete().gt("id", 0);
  assertOk(error, "Suppression des invités");
}

async function deleteCabins() {
  // cabin_images est supprimé automatiquement (ON DELETE CASCADE)
  const { error } = await supabase.from("cabins").delete().gt("id", 0);
  assertOk(error, "Suppression des cabines");
}

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------
async function createGuests() {
  const { error } = await supabase.from("guests").insert(guests);
  assertOk(error, "Création des invités");
}

async function createCabins() {
  const { error } = await supabase.from("cabins").insert(cabins);
  assertOk(error, "Création des cabines");
}

async function createCabinImages() {
  const { data: cabinIds, error } = await supabase
    .from("cabins")
    .select("id")
    .order("id");
  assertOk(error, "Récupération des cabines");

  if (!cabinIds?.length) return;

  // Chaque cabine reçoit son image principale + 2 photos secondaires
  const rows = [];
  cabinIds.forEach(({ id }, index) => {
    const primary = IMAGE_POOL[index % IMAGE_POOL.length];
    rows.push({
      cabin_id: id,
      image_url: primary,
      display_order: 0,
      is_primary: true,
    });
    for (let i = 0; i < 2; i++) {
      rows.push({
        cabin_id: id,
        image_url: IMAGE_POOL[(index + i + 1) % IMAGE_POOL.length],
        display_order: i + 1,
        is_primary: false,
      });
    }
  });

  const { error: imagesError } = await supabase
    .from("cabin_images")
    .insert(rows);

  // Si la migration n'est pas encore passée, on ne bloque pas l'import
  if (imagesError) {
    toast(
      "Photos multiples ignorées : exécutez supabase-migrations/01_add_cabin_images.sql",
      { icon: "⚠️", duration: 6000 }
    );
  }
}

async function createBookings() {
  const { data: guestsIds, error: guestsError } = await supabase
    .from("guests")
    .select("id")
    .order("id");
  assertOk(guestsError, "Récupération des invités");

  const { data: cabinsIds, error: cabinsError } = await supabase
    .from("cabins")
    .select("id")
    .order("id");
  assertOk(cabinsError, "Récupération des cabines");

  const allGuestIds = (guestsIds ?? []).map((guest) => guest.id);
  const allCabinIds = (cabinsIds ?? []).map((cabin) => cabin.id);

  if (!allGuestIds.length || !allCabinIds.length) {
    throw new Error("Importez d'abord les invités et les cabines");
  }

  const finalBookings = bookings.map((booking) => {
    const cabin = cabins.at(booking.cabinId - 1);
    const numNights = subtractDates(booking.endDate, booking.startDate);
    const cabinPrice = numNights * (cabin.regularPrice - cabin.discount);
    const hasBreakfast = booking.hasBreakfast
      ? numNights * 15 * booking.numGuests
      : 0;
    const hasBabySitter = booking.hasBabySitter ? numNights * 30 : 0;
    const hasTransportVip = booking.hasTransportVip ? 100 : 0;

    const extrasPrice = hasBreakfast + hasBabySitter + hasTransportVip;
    const totalPrice = cabinPrice + extrasPrice;

    let status;
    if (
      isPast(new Date(booking.endDate)) &&
      !isToday(new Date(booking.endDate))
    )
      status = "checked-out";
    if (
      isFuture(new Date(booking.startDate)) ||
      isToday(new Date(booking.startDate))
    )
      status = "unconfirmed";
    if (
      (isFuture(new Date(booking.endDate)) ||
        isToday(new Date(booking.endDate))) &&
      isPast(new Date(booking.startDate)) &&
      !isToday(new Date(booking.startDate))
    )
      status = "checked-in";

    return {
      ...booking,
      numNights,
      cabinPrice,
      extrasPrice,
      totalPrice,
      guestId: allGuestIds.at((booking.guestId - 1) % allGuestIds.length),
      cabinId: allCabinIds.at((booking.cabinId - 1) % allCabinIds.length),
      status,
    };
  });

  const { error } = await supabase.from("bookings").insert(finalBookings);
  assertOk(error, "Création des réservations");

  return finalBookings.length;
}

// ---------------------------------------------------------------------------
// Composant
// ---------------------------------------------------------------------------
function Uploader() {
  const [isLoading, setIsLoading] = useState(false);

  async function run(task, successMessage) {
    setIsLoading(true);
    const toastId = toast.loading("Import en cours…");
    try {
      const message = await task();
      toast.success(message ?? successMessage, { id: toastId, duration: 5000 });
    } catch (error) {
      console.error(error);
      toast.error(error.message ?? "Import impossible", {
        id: toastId,
        duration: 6000,
      });
    } finally {
      setIsLoading(false);
    }
  }

  function uploadAll() {
    const confirmed = window.confirm(
      "Tout importer va SUPPRIMER les réservations, invités et cabines existants.\nContinuer ?"
    );
    if (!confirmed) return;

    const typed = window.prompt(
      'Confirmation définitive : tapez "SUPPRIMER" pour lancer la réinitialisation.'
    );
    if (typed !== "SUPPRIMER") {
      toast.error("Import annulé.");
      return;
    }

    run(async () => {
      await deleteBookings();
      await deleteGuests();
      await deleteCabins();

      await createGuests();
      await createCabins();
      await createBookings();
      await createCabinImages();

      return `Import terminé : ${guests.length} invités, ${cabins.length} cabines, ${bookings.length} réservations`;
    });
  }

  function uploadBookings() {
    const confirmed = window.confirm(
      "Réinitialiser toutes les réservations avec les données de démo ?\nContinuer ?"
    );
    if (!confirmed) return;

    run(async () => {
      await deleteBookings();
      const count = await createBookings();
      return `${count} réservations importées`;
    });
  }

  return (
    <StyleUploader>
      <h3>DONNÉES DE DÉMO</h3>

      <Button onClick={uploadAll} disabled={isLoading}>
        {isLoading ? "Import…" : "Tout importer"}
      </Button>

      <Button onClick={uploadBookings} disabled={isLoading}>
        Réservations uniquement
      </Button>

      <Hint>
        Historique 14 mois + 5 mois à venir
      </Hint>
    </StyleUploader>
  );
}

export default Uploader;
