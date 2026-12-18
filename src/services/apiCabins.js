import supabase, { supabaseUrl } from "./supabase";

export async function getCabins() {
  const { data: cabins, error } = await supabase
    .from("cabins")
    .select(`
      *,
      cabin_images (
        id,
        image_url,
        display_order,
        is_primary
      )
    `)
    .order("display_order", { foreignTable: "cabin_images" });

  if (error) {
    console.error(error);
    throw new Error(`Cabins could not be loaded : ${error.message}`);
  }

  return cabins.map((cabin) => {
    // Trier les images : primaire en premier, puis par display_order
    const sortedImages = [...(cabin.cabin_images || [])].sort((a, b) => {
      if (a.is_primary && !b.is_primary) return -1;
      if (!a.is_primary && b.is_primary) return 1;
      return a.display_order - b.display_order;
    });

    const primaryImage = sortedImages.find((img) => img.is_primary) || sortedImages[0];
    const normalizedPrimary = primaryImage?.image_url?.replace(
      /(\/cabin-\d{3})\.(?:avif|webp)(?=$|[?#])/i,
      "$1.jpg"
    );

    return {
      ...cabin,
      image: normalizedPrimary, // Pour compatibilité avec l'existant
      images: sortedImages.map((img) => ({
        ...img,
        image_url: img.image_url?.replace(
          /(\/cabin-\d{3})\.(?:avif|webp)(?=$|[?#])/i,
          "$1.jpg"
        ),
      })),
    };
  });
}

export async function createEditCabin(newCabin, id) {
  const { images, ...rawData } = newCabin;
  const imageFiles = Array.isArray(images) ? images.filter((f) => f instanceof File) : [];
  const orderedExisting = Array.isArray(images) ? images.filter((f) => typeof f === "string") : [];

  // 1. Créer ou mettre à jour le cabin.
  // On n'envoie QUE des colonnes réelles de la table "cabins" :
  // sinon PostgREST rejette la requête (ex: cabin_images, removedImages).
  const CABIN_COLUMNS = [
    "name",
    "maxCapacity",
    "regularPrice",
    "discount",
    "description",
    "image",
  ];
  const cabinData = {};
  CABIN_COLUMNS.forEach((key) => {
    if (rawData[key] !== undefined) cabinData[key] = rawData[key];
  });
  if (cabinData.maxCapacity !== undefined)
    cabinData.maxCapacity = Number(cabinData.maxCapacity);
  if (cabinData.regularPrice !== undefined)
    cabinData.regularPrice = Number(cabinData.regularPrice);
  if (cabinData.discount !== undefined)
    cabinData.discount = Number(cabinData.discount) || 0;

  let query = supabase.from("cabins");
  if (!id) query = query.insert([cabinData]).select().single();
  if (id) query = query.update(cabinData).eq("id", id).select().single();

  const { data: cabin, error: cabinError } = await query;

  if (cabinError) {
    console.error(cabinError);
    throw new Error(`Cabin could not be saved : ${cabinError.message}`);
  }

  const cabinId = cabin.id;

  // Normalisation utilisée pour comparer les URLs renvoyées par l'API
  // (getCabins convertit .avif/.webp en .jpg) avec celles stockées en base.
  const normalizeUrl = (url) =>
    url
      ? url.replace(/(\/cabin-\d{3})\.(?:avif|webp)(?=$|[?#])/i, "$1.jpg")
      : url;

  // 2. Synchroniser les images existantes
  const { data: currentRows, error: currentError } = await supabase
    .from("cabin_images")
    .select("id, image_url")
    .eq("cabin_id", cabinId);

  if (currentError) {
    console.error(currentError);
    throw new Error(`Images could not be loaded : ${currentError.message}`);
  }

  const rowsByUrl = new Map();
  (currentRows ?? []).forEach((row) => {
    rowsByUrl.set(normalizeUrl(row.image_url), row);
  });

  const keptUrls = new Set(orderedExisting.map(normalizeUrl));
  const removedRows = (currentRows ?? []).filter(
    (row) => !keptUrls.has(normalizeUrl(row.image_url))
  );

  // Suppression en base
  if (removedRows.length > 0) {
    const { error: deleteError } = await supabase
      .from("cabin_images")
      .delete()
      .in("id", removedRows.map((row) => row.id));

    if (deleteError) {
      throw new Error(`Image could not be removed : ${deleteError.message}`);
    }

    // Nettoyage storage : on ne supprime jamais les visuels par défaut
    // (cabin-00X.jpg) qui peuvent être partagés par plusieurs cabines.
    const removableFiles = removedRows
      .map((row) => row.image_url.split("/").pop())
      .filter((name) => name && !/^cabin-\d{3}\.(jpe?g|avif|webp)$/i.test(name));

    if (removableFiles.length > 0) {
      await supabase.storage.from("cabin-images").remove(removableFiles);
    }
  }

  // 3. Réordonner les images conservées (après remise à zéro de la principale
  //    pour respecter l'index unique "une seule image primaire").
  const keptRows = orderedExisting
    .map((url) => rowsByUrl.get(normalizeUrl(url)))
    .filter(Boolean);

  if ((currentRows ?? []).length > 0) {
    await supabase
      .from("cabin_images")
      .update({ is_primary: false })
      .eq("cabin_id", cabinId);
  }

  for (let i = 0; i < keptRows.length; i++) {
    const { error } = await supabase
      .from("cabin_images")
      .update({ display_order: i, is_primary: i === 0 })
      .eq("id", keptRows[i].id);

    if (error) {
      throw new Error(`Image could not be reordered : ${error.message}`);
    }
  }

  // 4. Uploader les nouvelles images
  const totalAfter = keptRows.length + imageFiles.length;
  if (totalAfter > 10) {
    throw new Error(
      `Maximum 10 images par cabine (${keptRows.length} existantes + ${imageFiles.length} nouvelles)`
    );
  }

  for (let i = 0; i < imageFiles.length; i++) {
    const file = imageFiles[i];
    const fileName = `${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}-${file.name}`.replaceAll("/", "");
    const imagePath = `${supabaseUrl}/storage/v1/object/public/cabin-images/${fileName}`;

    // Upload vers Storage
    const { error: storageError } = await supabase.storage
      .from("cabin-images")
      .upload(fileName, file);

    if (storageError) {
      console.error(storageError);
      throw new Error("Erreur upload image : " + storageError.message);
    }

    // Insérer en base
    const { error: dbError } = await supabase.from("cabin_images").insert([
      {
        cabin_id: cabinId,
        image_url: imagePath,
        display_order: keptRows.length + i,
        // La première image devient principale si aucune n'est conservée
        is_primary: keptRows.length === 0 && i === 0,
      },
    ]);

    if (dbError) {
      // Rollback storage
      await supabase.storage.from("cabin-images").remove([fileName]);
      console.error(dbError);
      throw new Error("Erreur sauvegarde image en base : " + dbError.message);
    }
  }

  // 5. Garder cabins.image synchronisé avec l'image principale
  //    (utilisé par le site public / les anciens écrans).
  const { data: primaryRow } = await supabase
    .from("cabin_images")
    .select("image_url")
    .eq("cabin_id", cabinId)
    .order("is_primary", { ascending: false })
    .order("display_order", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (primaryRow?.image_url) {
    await supabase
      .from("cabins")
      .update({ image: primaryRow.image_url })
      .eq("id", cabinId);
  }

  // 6. Retourner le cabin avec ses images à jour
  return getCabinById(cabinId);
}

export async function getCabinById(id) {
  const { data, error } = await supabase
    .from("cabins")
    .select(`
      *,
      cabin_images (
        id,
        image_url,
        display_order,
        is_primary
      )
    `)
    .eq("id", id)
    .order("display_order", { foreignTable: "cabin_images" })
    .single();

  if (error) {
    console.error(error);
    throw new Error(`Cabin not found : ${error.message}`);
  }

  const sortedImages = [...(data.cabin_images || [])].sort((a, b) => {
    if (a.is_primary && !b.is_primary) return -1;
    if (!a.is_primary && b.is_primary) return 1;
    return a.display_order - b.display_order;
  });

  const primaryImage = sortedImages.find((img) => img.is_primary) || sortedImages[0];

  return {
    ...data,
    image: primaryImage?.image_url?.replace(/(\/cabin-\d{3})\.(?:avif|webp)(?=$|[?#])/i, "$1.jpg"),
    images: sortedImages.map((img) => ({
      ...img,
      image_url: img.image_url?.replace(/(\/cabin-\d{3})\.(?:avif|webp)(?=$|[?#])/i, "$1.jpg"),
    })),
  };
}

export async function deleteCabin(id) {
  // 1. Récupérer les images pour nettoyer le storage
  const { data: images } = await supabase
    .from("cabin_images")
    .select("image_url")
    .eq("cabin_id", id);

  // 2. Supprimer le cabin (cascade supprime cabin_images via FK)
  const { data, error } = await supabase.from("cabins").delete().eq("id", id);

  if (error) {
    console.error(error);
    throw new Error("Cabin could not be deleted");
  }

  // 3. Nettoyer le storage
  if (images?.length) {
    const fileNames = images.map((img) => img.image_url.split("/").pop());
    await supabase.storage.from("cabin-images").remove(fileNames);
  }

  return data;
}

export async function reorderCabinImages(cabinId, imageIds) {
  // imageIds = array d'ids dans le nouvel ordre
  const updates = imageIds.map((imageId, index) =>
    supabase
      .from("cabin_images")
      .update({ display_order: index, is_primary: index === 0 })
      .eq("id", imageId)
      .eq("cabin_id", cabinId)
  );

  const results = await Promise.all(updates);
  const errors = results.filter((r) => r.error);
  if (errors.length) throw new Error("Erreur réordonnancement: " + errors[0].error.message);

  return getCabinById(cabinId);
}

export async function setPrimaryImage(cabinId, imageId) {
  // Mettre toutes les images à is_primary = false
  await supabase.from("cabin_images").update({ is_primary: false }).eq("cabin_id", cabinId);
  // Mettre la sélectionnée à true
  const { error } = await supabase
    .from("cabin_images")
    .update({ is_primary: true, display_order: 0 })
    .eq("id", imageId)
    .eq("cabin_id", cabinId);

  if (error) throw new Error("Erreur définition image principale: " + error.message);

  // Décaler les autres display_order
  const { data: otherImages } = await supabase
    .from("cabin_images")
    .select("id")
    .eq("cabin_id", cabinId)
    .neq("id", imageId)
    .order("display_order");

  for (let i = 0; i < (otherImages?.length || 0); i++) {
    await supabase
      .from("cabin_images")
      .update({ display_order: i + 1 })
      .eq("id", otherImages[i].id);
  }

  return getCabinById(cabinId);
}

export async function deleteCabinImage(imageId, cabinId) {
  const { data: image } = await supabase
    .from("cabin_images")
    .select("image_url, is_primary, display_order")
    .eq("id", imageId)
    .single();

  if (!image) throw new Error("Image non trouvée");

  const wasPrimary = image.is_primary;

  // Supprimer de la base
  const { error } = await supabase.from("cabin_images").delete().eq("id", imageId);
  if (error) throw new Error("Erreur suppression image: " + error.message);

  // Nettoyer storage
  const fileName = image.image_url.split("/").pop();
  await supabase.storage.from("cabin-images").remove([fileName]);

  // Si c'était l'image principale, promouvoir la suivante
  if (wasPrimary) {
    const { data: nextImage } = await supabase
      .from("cabin_images")
      .select("id")
      .eq("cabin_id", cabinId)
      .order("display_order")
      .limit(1)
      .single();

    if (nextImage) {
      await supabase
        .from("cabin_images")
        .update({ is_primary: true, display_order: 0 })
        .eq("id", nextImage.id);
    }
  }

  // Réindexer les display_order
  const { data: remainingImages } = await supabase
    .from("cabin_images")
    .select("id")
    .eq("cabin_id", cabinId)
    .order("display_order");

  for (let i = 0; i < (remainingImages?.length || 0); i++) {
    await supabase
      .from("cabin_images")
      .update({ display_order: i })
      .eq("id", remainingImages[i].id);
  }

  return getCabinById(cabinId);
}
