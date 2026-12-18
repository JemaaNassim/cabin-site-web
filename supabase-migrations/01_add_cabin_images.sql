-- 1. Table pour stocker plusieurs images par cabin
CREATE TABLE cabin_images (
  id BIGSERIAL PRIMARY KEY,
  cabin_id BIGINT NOT NULL REFERENCES cabins(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  display_order INT DEFAULT 0,
  is_primary BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index pour performance
CREATE INDEX idx_cabin_images_cabin_id ON cabin_images(cabin_id);
CREATE INDEX idx_cabin_images_display_order ON cabin_images(cabin_id, display_order);

-- Contrainte : max 10 images par cabin
CREATE OR REPLACE FUNCTION check_max_cabin_images()
RETURNS TRIGGER AS $$
BEGIN
  IF (SELECT COUNT(*) FROM cabin_images WHERE cabin_id = NEW.cabin_id) >= 10 THEN
    RAISE EXCEPTION 'Maximum 10 images par cabin autorisé';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_max_cabin_images
BEFORE INSERT ON cabin_images
FOR EACH ROW EXECUTE FUNCTION check_max_cabin_images();

-- Contrainte : une seule image primaire par cabin
CREATE UNIQUE INDEX idx_cabin_images_primary 
ON cabin_images(cabin_id) 
WHERE is_primary = TRUE;

-- 2. Migrer l'image existante de cabins.image vers cabin_images
INSERT INTO cabin_images (cabin_id, image_url, display_order, is_primary)
SELECT id, image, 0, TRUE
FROM cabins
WHERE image IS NOT NULL AND image != '';

-- 3. Optionnel : garder cabins.image pour compatibilité (ou supprimer plus tard)
-- ALTER TABLE cabins DROP COLUMN image; -- À faire après validation

-- 4. Politiques RLS (si RLS activé sur cabins)
ALTER TABLE cabin_images ENABLE ROW LEVEL SECURITY;

-- Lecture publique (pour le site public Next.js)
CREATE POLICY "Public read access" ON cabin_images
FOR SELECT USING (true);

-- Écriture authentifiée (admin dashboard)
CREATE POLICY "Authenticated insert" ON cabin_images
FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated update" ON cabin_images
FOR UPDATE USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated delete" ON cabin_images
FOR DELETE USING (auth.role() = 'authenticated');

-- 5. Bucket Storage : vérifier que 'cabin-images' existe et est public
-- (Déjà configuré normalement)