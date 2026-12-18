import { useForm, useFieldArray } from "react-hook-form";
import PropTypes from "prop-types";
import { useState, useCallback, useEffect, useRef } from "react";
import Input from "../../ui/Input";
import Form from "../../ui/Form";
import Button from "../../ui/Button";
import Textarea from "../../ui/Textarea";
import FormRow from "../../ui/FormRow";
import { HiPhoto, HiTrash, HiArrowPath, HiStar, HiCheckCircle } from "react-icons/hi2";
import styled from "styled-components";

import { useCreateCabin } from "./useCreateCabin";
import { useEditCabin } from "./useEditCabin";
import { MAX_CABIN_IMAGES } from "../../utils/constants";

const MAX_IMAGES = MAX_CABIN_IMAGES;

const ImagePreviewGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 16px;
  margin-top: 12px;
`;

const ImagePreviewItem = styled.div`
  position: relative;
  aspect-ratio: 4/3;
  border-radius: 10px;
  overflow: hidden;
  border: 2px solid ${({ $isPrimary }) => ($isPrimary ? "var(--color-brand-600)" : "var(--color-grey-300)")};
  background: var(--color-grey-100);
  transition: all 0.2s;
  box-shadow: ${({ $isPrimary }) => ($isPrimary ? "0 0 0 2px var(--color-brand-100)" : "none")};
  
  &:hover {
    border-color: var(--color-brand-600);
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(0,0,0,0.08);
  }
`;

const PreviewImage = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.2s;
  
  ${ImagePreviewItem}:hover & {
    transform: scale(1.05);
  }
`;

// Supprimé: Overlay (non utilisé - remplacé par TopActions/BottomActions)

const TopActions = styled.div`
  display: flex;
  gap: 6px;
  width: 100%;
  justify-content: space-between;
`;

const BottomActions = styled.div`
  display: flex;
  gap: 8px;
`;

const Badge = styled.span`
  background: var(--color-brand-600);
  color: white;
  font-size: 10px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 10px;
  text-transform: uppercase;
  letter-spacing: 0.3px;
`;

const DragHandle = styled.div`
  background: rgba(255, 255, 255, 0.9);
  border-radius: 50%;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  color: var(--color-grey-600);
  flex-shrink: 0;
  
  &:active {
    cursor: grabbing;
  }
`;

const ActionButton = styled.button`
  background: rgba(255, 255, 255, 0.95);
  border: none;
  border-radius: 50%;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--color-grey-700);
  transition: all 0.15s;
  box-shadow: 0 2px 8px rgba(0,0,0,0.12);
  
  &:hover {
    background: white;
    transform: scale(1.1);
  }
  
  &.danger:hover {
    color: var(--color-red-600);
  }
  
  &.primary:hover {
    color: var(--color-brand-600);
  }
  
  &.success {
    color: var(--color-green-600);
  }
`;

const DropZone = styled.div`
  border: 2px dashed var(--color-grey-400);
  border-radius: 14px;
  padding: 40px 20px;
  text-align: center;
  background: var(--color-grey-50);
  transition: all 0.2s;
  cursor: pointer;
  position: relative;
  overflow: hidden;
  
  &::before {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, var(--color-brand-100) 0%, transparent 60%);
    opacity: 0;
    transition: opacity 0.2s;
  }
  
  &.active {
    border-color: var(--color-brand-600);
    background: var(--color-brand-50);
    
    &::before {
      opacity: 1;
    }
  }
  
  &.has-images {
    padding: 20px;
    min-height: auto;
  }
  
  &:focus-within {
    outline: 2px solid var(--color-brand-500);
    outline-offset: 2px;
  }
`;

const DropZoneContent = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  color: var(--color-grey-600);
  position: relative;
  z-index: 1;
`;

const FileInputHidden = styled.input`
  display: none;
`;

const ImageCount = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: var(--color-grey-500);
  margin-bottom: 4px;
  
  strong {
    color: var(--color-grey-700);
  }
`;

const LimitBadge = styled.span`
  font-size: 11px;
  background: var(--color-grey-200);
  color: var(--color-grey-600);
  padding: 2px 8px;
  border-radius: 10px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
`;

const PrimaryIndicator = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: var(--color-brand-50);
  border: 1px solid var(--color-brand-200);
  border-radius: 8px;
  font-size: 12px;
  color: var(--color-brand-700);
  margin-top: 8px;
`;

// Supprimé: UploadProgress (non utilisé pour l'instant)

function CreateCabinForm({ cabinToEdit = {}, onCloseModal }) {
  const { isCreating, createCabin } = useCreateCabin();
  const { isEditing, editCabin } = useEditCabin();
  const isWorking = isCreating || isEditing;

  const { id: editId, images: existingImages = [], ...editValues } = cabinToEdit;
  const isEditSession = Boolean(editId);

  // Ne garder que les champs du formulaire : évite d'envoyer à Supabase
  // des colonnes inexistantes (cabin_images, image, created_at…).
  const defaultValues = isEditSession
    ? {
        name: editValues.name ?? "",
        maxCapacity: editValues.maxCapacity ?? "",
        regularPrice: editValues.regularPrice ?? "",
        discount: editValues.discount ?? 0,
        description: editValues.description ?? "",
      }
    : {};

  const [previews, setPreviews] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState(null);

  const { register, handleSubmit, reset, getValues, control, setValue, formState } = useForm({
    defaultValues,
  });
  const { errors } = formState;

  // Initialiser les images existantes
  const existingImageUrls = existingImages.map((img) => img.image_url);

  // Générer les previews pour les nouveaux fichiers
  const generatePreviews = useCallback((files) => {
    const newPreviews = [];
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      if (file.size > 5 * 1024 * 1024) {
        alert(`"${file.name}" dépasse 5 Mo`);
        continue;
      }
      const url = URL.createObjectURL(file);
      newPreviews.push({ file, url, id: `new-${Date.now()}-${Math.random()}` });
    }
    setPreviews((prev) => [...prev, ...newPreviews]);
  }, []);

  // Gérer le drop
  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    const remainingSlots = MAX_IMAGES - existingImageUrls.length - previews.length;
    if (remainingSlots <= 0) return;
    generatePreviews(files.slice(0, remainingSlots));
  }, [existingImageUrls.length, previews.length, generatePreviews]);

  const handleFileSelect = useCallback((e) => {
    const files = Array.from(e.target.files);
    const remainingSlots = MAX_IMAGES - existingImageUrls.length - previews.length;
    if (remainingSlots <= 0) return;
    generatePreviews(files.slice(0, remainingSlots));
    e.target.value = "";
  }, [existingImageUrls.length, previews.length, generatePreviews]);

  const removePreview = useCallback((id) => {
    setPreviews((prev) => {
      const removed = prev.find(p => p.id === id);
      if (removed) URL.revokeObjectURL(removed.url);
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const removeExistingImage = useCallback((url) => {
    setValue("removedImages", [...(getValues("removedImages") || []), url]);
  }, [getValues, setValue]);

  // Drag & Drop pour réordonner
  const handleDragStart = (index) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== index) {
      move(draggedIndex, index);
      setDraggedIndex(index);
    }
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  const { move } = useFieldArray({
    control,
    name: "images",
  });

  const setPrimary = (index) => {
    move(index, 0);
  };

  const totalImages = existingImageUrls.length + previews.length;
  const canAddMore = totalImages < MAX_IMAGES && !isWorking;

  function onSubmit(rawData) {
    // On retire les champs techniques du formulaire avant l'envoi
    const data = { ...rawData };
    delete data.images;
    delete data.removedImages;

    const keptExistingUrls = existingImageUrls.filter(
      (url) => !(rawData.removedImages || []).includes(url)
    );

    const allImages = [...keptExistingUrls, ...previews.map((p) => p.file)];

    if (isEditSession) {
      editCabin(
        { newCabinData: { ...data, images: allImages }, id: editId },
        {
          onSuccess: () => {
            cleanupPreviews();
            reset();
            onCloseModal?.();
          },
        }
      );
    } else {
      createCabin(
        { ...data, images: allImages },
        {
          onSuccess: () => {
            cleanupPreviews();
            reset();
            onCloseModal?.();
          },
        }
      );
    }
  }

  const previewsRef = useRef([]);
  useEffect(() => {
    previewsRef.current = previews;
  }, [previews]);

  // Nettoyage des URLs blob au démontage uniquement.
  // Avant : un effect dépendant de `previews` rappelait setPreviews([]) en
  // boucle sous StrictMode -> gel / page blanche à l'ouverture du modal.
  useEffect(
    () => () => {
      previewsRef.current.forEach((p) => URL.revokeObjectURL(p.url));
    },
    []
  );

  const cleanupPreviews = useCallback(() => {
    previewsRef.current.forEach((p) => URL.revokeObjectURL(p.url));
    setPreviews([]);
  }, []);

  function onError() {
    // console.log(errors);
  }

  return (
    <Form
      onSubmit={handleSubmit(onSubmit, onError)}
      type={onCloseModal ? "modal" : "regular"}
    >
      <FormRow label="Nom de la cabine" error={errors?.name?.message}>
        <Input
          type="text"
          id="name"
          disabled={isWorking}
          placeholder="Ex: SereniCabin"
          {...register("name", {
            required: "Ce champ est requis",
          })}
        />
      </FormRow>

      <FormRow label="Capacité maximale" error={errors?.maxCapacity?.message}>
        <Input
          type="number"
          id="maxCapacity"
          disabled={isWorking}
          min="1"
          placeholder="1–10"
          {...register("maxCapacity", {
            required: "Ce champ est requis",
            min: {
              value: 1,
              message: "La capacité doit être ≥ 1",
            },
          })}
        />
      </FormRow>

      <FormRow label="Prix régulier (€)" error={errors?.regularPrice?.message}>
        <Input
          type="number"
          id="regularPrice"
          disabled={isWorking}
          min="1"
          step="1"
          placeholder="Ex: 150"
          {...register("regularPrice", {
            required: "Ce champ est requis",
            min: {
              value: 1,
              message: "Le prix doit être ≥ 1",
            },
          })}
        />
      </FormRow>

      <FormRow label="Remise (€)" error={errors?.discount?.message}>
        <Input
          type="number"
          id="discount"
          disabled={isWorking}
          min="0"
          defaultValue={0}
          placeholder="0 = pas de remise"
          {...register("discount", {
            required: "Ce champ est requis",
            validate: (value) =>
              value <= getValues().regularPrice ||
              "La remise doit être inférieure au prix régulier",
          })}
        />
      </FormRow>

      <FormRow
        label="Description (site web)"
        error={errors?.description?.message}
      >
        <Textarea
          id="description"
          disabled={isWorking}
          rows={4}
          placeholder="Décrivez la cabine pour le site public…"
          {...register("description", {
            required: "Ce champ est requis",
          })}
        />
      </FormRow>

      <FormRow label="Photos de la cabine (max 10)">
        <ImageCount>
          <span>{totalImages} / {MAX_IMAGES} images</span>
          <strong>{totalImages > 0 ? `${totalImages} image${totalImages > 1 ? "s" : ""}` : ""}</strong>
        </ImageCount>

        {totalImages > 0 && (
          <LimitBadge>{totalImages === MAX_IMAGES ? "Limite atteinte" : "Vous pouvez encore ajouter"}</LimitBadge>
        )}

        {/* Grille d'images : existantes + nouvelles previews */}
        {(existingImageUrls.length > 0 || previews.length > 0) && (
          <ImagePreviewGrid>
            {existingImageUrls.map((url, idx) => (
              <ImagePreviewItem
                key={url}
                $isPrimary={idx === 0}
                draggable
                onDragStart={() => handleDragStart(idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDragEnd={handleDragEnd}
              >
                <TopActions>
                  <DragHandle title="Glisser pour réordonner"><HiArrowPath /></DragHandle>
                  {idx === 0 && (
                    <span className="success" title="Image principale"><HiCheckCircle size={16} /></span>
                  )}
                </TopActions>
                {idx === 0 && <Badge>Principale</Badge>}
                <PreviewImage src={url} alt={`Photo existante ${idx + 1}`} />
                <BottomActions>
                  <ActionButton className="primary" type="button" onClick={(e) => { e.stopPropagation(); setPrimary(idx); }} title="Définir comme principale" disabled={idx === 0}><HiStar /></ActionButton>
                  <ActionButton className="danger" type="button" onClick={(e) => { e.stopPropagation(); removeExistingImage(url); }} title="Supprimer"><HiTrash /></ActionButton>
                </BottomActions>
              </ImagePreviewItem>
            ))}
            {previews.map((preview, idx) => {
              const globalIdx = existingImageUrls.length + idx;
              return (
                <ImagePreviewItem
                  key={preview.id}
                  $isPrimary={globalIdx === 0}
                  draggable
                  onDragStart={() => handleDragStart(globalIdx)}
                  onDragOver={(e) => handleDragOver(e, globalIdx)}
                  onDragEnd={handleDragEnd}
                >
                  <TopActions>
                    <DragHandle title="Glisser pour réordonner"><HiArrowPath /></DragHandle>
                    {globalIdx === 0 && (
                      <span className="success" title="Image principale"><HiCheckCircle size={16} /></span>
                    )}
                  </TopActions>
                  {globalIdx === 0 && <Badge>Principale</Badge>}
                  <PreviewImage src={preview.url} alt={`Nouvelle photo ${idx + 1}`} />
                  <BottomActions>
                    <ActionButton className="primary" type="button" onClick={(e) => { e.stopPropagation(); setPrimary(globalIdx); }} title="Définir comme principale" disabled={globalIdx === 0}><HiStar /></ActionButton>
                    <ActionButton className="danger" type="button" onClick={(e) => { e.stopPropagation(); removePreview(preview.id); }} title="Supprimer"><HiTrash /></ActionButton>
                  </BottomActions>
                </ImagePreviewItem>
              );
            })}
          </ImagePreviewGrid>
        )}

        {/* Zone de drop */}
        <DropZone
          className={`${dragOver ? "active" : ""} ${totalImages > 0 ? "has-images" : ""}`}
          onDragOver={(e) => { e.preventDefault(); canAddMore && setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => canAddMore && document.getElementById("multi-file-input")?.click()}
          tabIndex={0}
          onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && canAddMore) document.getElementById("multi-file-input")?.click(); }}
        >
          <FileInputHidden
            id="multi-file-input"
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileSelect}
            disabled={!canAddMore || isWorking}
          />
          <DropZoneContent>
            <HiPhoto style={{ fontSize: "42px", color: "var(--color-grey-400)" }} />
            {totalImages === 0 ? (
              <>
                <p style={{ margin: 0, fontSize: "17px", fontWeight: 500 }}>
                  Glissez-déposez ou cliquez pour ajouter des photos
                </p>
                <p style={{ margin: 0, fontSize: "13px", color: "var(--color-grey-500)" }}>
                  Maximum {MAX_IMAGES} images • La première devient l&apos;image principale
                </p>
              </>
            ) : (
              <p style={{ margin: 0, fontSize: "15px", fontWeight: 500 }}>
                {canAddMore ? "Ajouter d&apos;autres photos" : "Maximum atteint (10 images)"}
              </p>
            )}
          </DropZoneContent>
        </DropZone>

        {totalImages > 0 && (
          <PrimaryIndicator>
            <HiStar size={14} /> L&apos;image en position 1 (bordure bleue) sera l&apos;image principale
            sur le site public et dans les listings.
          </PrimaryIndicator>
        )}
      </FormRow>

      <FormRow>
        <Button
          variation="secondary"
          type="reset"
          onClick={() => {
            cleanupPreviews();
            onCloseModal?.();
          }}
          disabled={isWorking}
        >
          Annuler
        </Button>
        <Button disabled={isWorking || totalImages === 0}>
          {isWorking ? (isEditSession ? "Enregistrement…" : "Création…") : (isEditSession ? "Enregistrer" : "Créer la cabine")}
        </Button>
      </FormRow>
    </Form>
  );
}

CreateCabinForm.propTypes = {
  cabinToEdit: PropTypes.shape({
    id: PropTypes.number,
    name: PropTypes.string,
    maxCapacity: PropTypes.number,
    regularPrice: PropTypes.number,
    discount: PropTypes.number,
    description: PropTypes.string,
    images: PropTypes.arrayOf(PropTypes.shape({
      id: PropTypes.number,
      image_url: PropTypes.string,
      display_order: PropTypes.number,
      is_primary: PropTypes.bool,
    })),
  }),
  onCloseModal: PropTypes.func,
};

CreateCabinForm.defaultProps = {
  cabinToEdit: {},
  onCloseModal: null,
};

export default CreateCabinForm;
