"use client";

/**
 * Wraps action content so it anchors to the bottom on mobile
 * and floats inline on desktop. Used for decision modals.
 */
export default function ActionSheet({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="sm:contents fixed sm:static inset-x-0 bottom-0 z-30 sm:z-auto p-2 sm:p-0">
      {children}
    </div>
  );
}
