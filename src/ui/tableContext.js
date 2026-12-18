import { createContext } from "react";

// Contexte partagé par Table et VirtualizedTable : expose les colonnes
// de la grille aux lignes (Table.Row / CabinRow / BookingRow...).
const TableContext = createContext();

export default TableContext;
