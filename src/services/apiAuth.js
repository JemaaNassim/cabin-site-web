import supabase, { supabaseUrl } from "./supabase";

const ADMIN_ROLE = "admin";
const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
const MAX_AVATAR_DIMENSION = 4096;
const ALLOWED_AVATAR_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function isAdminUser(user) {
  return user?.app_metadata?.role === ADMIN_ROLE;
}

export async function validateAvatarFile(file) {
  if (!file) return;
  const extension = ALLOWED_AVATAR_TYPES[file.type];
  if (!extension) {
    throw new Error("Format d’image non autorisé. Utilisez JPEG, PNG ou WebP.");
  }
  if (file.size > MAX_AVATAR_SIZE) {
    throw new Error("L’image ne doit pas dépasser 2 Mo.");
  }
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      const { width, height } = bitmap;
      bitmap.close?.();
      if (width > MAX_AVATAR_DIMENSION || height > MAX_AVATAR_DIMENSION) {
        throw new Error("Les dimensions de l’image ne doivent pas dépasser 4096 px.");
      }
      if (width === 0 || height === 0) {
        throw new Error("Image invalide.");
      }
    } catch (error) {
      if (error?.message?.includes("dimensions") || error?.message === "Image invalide.") {
        throw error;
      }
      throw new Error("Impossible de lire le fichier image.");
    }
  }
}

// L'inscription publique est désactivée : les comptes sont provisionnés par
// un administrateur (Supabase Dashboard) puis promus via la page Utilisateurs.
export async function signup() {
  throw new Error(
    "La création publique de comptes est désactivée. Contactez un administrateur."
  );
}

export async function login({ email, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) throw new Error(error.message);

  if (!isAdminUser(data.user)) {
    await supabase.auth.signOut();
    throw new Error("Accès réservé aux administrateurs.");
  }

  return data;
}

export async function getCurrentUser() {
  const { data: session } = await supabase.auth.getSession();
  if (!session.session) return null;

  const { data, error } = await supabase.auth.getUser();

  if (error) throw new Error(error.message);

  const user = data?.user;
  if (user && !isAdminUser(user)) {
    await supabase.auth.signOut();
    return null;
  }

  return user;
}

export async function logout() {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function requestPasswordReset(email) {
  if (!email) throw new Error("Adresse e-mail requise.");
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/account`,
  });
  if (error) throw new Error(error.message);
}

export async function updateCurrentUser({ password, fullName, avatar }) {
  let avatarUrl = null;

  if (avatar) {
    await validateAvatarFile(avatar);
    const extension = ALLOWED_AVATAR_TYPES[avatar.type];
    const fileName = `avatar-${crypto.randomUUID()}.${extension}`;

    const { error: storageError } = await supabase.storage
      .from("avatars")
      .upload(fileName, avatar, {
        contentType: avatar.type,
        upsert: false,
      });

    if (storageError) throw new Error(storageError.message);

    avatarUrl = `${supabaseUrl}/storage/v1/object/public/avatars/${fileName}`;
  }

  const data = {};
  if (fullName) data.fullName = fullName;
  if (avatarUrl) data.avatar = avatarUrl;

  const updatePayload = {};
  if (password) updatePayload.password = password;
  if (Object.keys(data).length > 0) updatePayload.data = data;

  if (Object.keys(updatePayload).length === 0) return null;

  const { data: updated, error } = await supabase.auth.updateUser(updatePayload);
  if (error) throw new Error(error.message);
  return updated;
}
