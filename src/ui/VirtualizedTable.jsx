import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef, useMemo } from "react";
import styled from "styled-components";
import PropTypes from "prop-types";

const VirtualizedContainer = styled.div`
  height: ${({ $height }) => $height};
  width: 100%;
  overflow: auto;
  border: 2px solid var(--color-grey-300);
  border-radius: 7px;
  background-color: var(--color-grey-0);
`;

const VirtualizedTableWrapper = styled.div`
  width: 100%;
  min-height: 100%;
  position: relative;
`;

const VirtualizedRow = styled.div`
  display: grid;
  grid-template-columns: ${({ $columns }) => $columns};
  column-gap: 3.4rem;
  align-items: center;
  padding: 1.2rem 2.4rem;
  position: absolute;
  top: ${({ $top }) => $top}px;
  left: 0;
  right: 0;
  transition: none;

  &:not(:last-child) {
    border-bottom: 1px solid var(--color-grey-100);
  }
`;

const VirtualizedHeader = styled.div`
  display: grid;
  grid-template-columns: ${({ $columns }) => $columns};
  column-gap: 3.4rem;
  align-items: center;
  padding: 1.6rem 2.4rem;
  background-color: var(--color-grey-50);
  border-bottom: 1px solid var(--color-grey-100);
  text-transform: uppercase;
  letter-spacing: 0.4px;
  font-weight: 600;
  color: var(--color-grey-600);
  font-size: 1.4rem;
  position: sticky;
  top: 0;
  z-index: 10;
`;

const EmptyState = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 200px;
  font-size: 1.6rem;
  font-weight: 500;
  color: var(--color-grey-500);
  text-align: center;
  padding: 2.4rem;
`;

function VirtualizedTable({ columns, data, render, children, height = "600px", itemHeight = 56, overscan = 5 }) {
  const parentRef = useRef(null);

  const virtualizer = useVirtualizer({
    count: data.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => itemHeight,
    overscan,
    paddingStart: 0,
    paddingEnd: 0,
  });

  // Extraire Header et Footer des children (Body n'est pas réutilisé :
  // les lignes sont rendues via `render` et virtualisées)
  const { Header, Footer } = useMemo(() => {
    let header = null;
    let footer = null;

    if (children) {
      const childArray = Array.isArray(children) ? children : [children];
      childArray.forEach((child) => {
        if (child?.type === Table.Header || child?.type?.displayName === "Header") header = child;
        if (child?.type === Table.Footer || child?.type?.displayName === "Footer") footer = child;
      });
    }
    return { Header: header, Footer: footer };
  }, [children]);

  if (!data.length) {
    return (
      <VirtualizedContainer $height={height} ref={parentRef}>
        <EmptyState>No data to show at the moment</EmptyState>
      </VirtualizedContainer>
    );
  }

  return (
    <VirtualizedContainer $height={height} ref={parentRef}>
      {/* Header fixe */}
      {Header && (
        <VirtualizedHeader $columns={columns}>
          {Header.props.children}
        </VirtualizedHeader>
      )}

      {/* Corps virtualisé */}
      <TableContext.Provider value={{ columns }}>
        <VirtualizedTableWrapper
          style={{ height: `${virtualizer.getTotalSize()}px` }}
        >
          {virtualizer.getVirtualItems().map((virtualRow) => (
            <VirtualizedRow
              key={virtualRow.key}
              $columns={columns}
              $top={virtualRow.start}
              style={{ height: `${virtualRow.size}px` }}
            >
              {render(data[virtualRow.index])}
            </VirtualizedRow>
          ))}
        </VirtualizedTableWrapper>
      </TableContext.Provider>

      {/* Footer */}
      {Footer && (
        <div style={{ position: "sticky", bottom: 0, zIndex: 5 }}>
          {Footer.props.children}
        </div>
      )}
    </VirtualizedContainer>
  );
}

// Composant Table original pour référence dans le memo
import Table, { TableContext } from "./Table";

VirtualizedTable.propTypes = {
  columns: PropTypes.string.isRequired,
  data: PropTypes.array.isRequired,
  render: PropTypes.func.isRequired,
  children: PropTypes.node,
  height: PropTypes.string,
  itemHeight: PropTypes.number,
  overscan: PropTypes.number,
};

VirtualizedTable.defaultProps = {
  children: null,
  height: "600px",
  itemHeight: 56,
  overscan: 5,
};

export default VirtualizedTable;