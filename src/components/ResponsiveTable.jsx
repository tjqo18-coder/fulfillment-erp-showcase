import React from 'react';

/**
 * Mobile‑first wrapper for tables.
 * Adds `overflow-x-auto` so tables scroll horizontally on narrow screens.
 * Props:
 *   - minWidth: optional string like "1300px" (adds Tailwind `min-w-[...]` class).
 *   - className: additional Tailwind classes for the <table> element.
 */
const ResponsiveTable = ({ minWidth = null, className = '', children }) => {
  const minWidthClass = minWidth ? `min-w-[${minWidth}]` : '';
  const tableClass = `w-full ${minWidthClass} ${className}`.trim();
  return (
    <div className="overflow-x-auto w-full">
      <table className={tableClass}>{children}</table>
    </div>
  );
};

export default ResponsiveTable;
