import { ExternalLink, MoreHorizontal, Trash2, Upload } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type CvListItem = {
  id: string;
  label: string;
  fileName: string | null;
  sizeLabel: string;
  usedLabel: string;
  isDefault: boolean;
  hasFile: boolean;
  /** Unused for a long time; shown as a quiet hint. */
  stale?: boolean;
};

/** The user's CVs as plain rows. Deleting always asks first. */
export function CvList({
  items,
  busy,
  onOpen,
  onSetDefault,
  onRename,
  onDelete,
  onUpload,
}: {
  items: CvListItem[];
  busy: boolean;
  onOpen(id: string): void;
  onSetDefault(id: string): void;
  onRename(id: string): void;
  onDelete(id: string): void;
  onUpload(): void;
}) {
  const [pendingDelete, setPendingDelete] = useState<CvListItem | null>(null);

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-border px-4 py-8">
        <p className="text-sm text-muted-foreground">No CV yet. Upload a PDF so SweJobs can check your fit and attach it to applications.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={onUpload} disabled={busy}>
          <Upload /> Upload PDF
        </Button>
      </div>
    );
  }

  return (
    <>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-row">
                <span className="truncate">{item.label}</span>
                {item.isDefault ? <Badge variant="neutral">Default</Badge> : null}
                {item.stale ? <span className="text-micro font-normal text-muted-foreground">unused 90+ days</span> : null}
              </p>
              <p className="truncate text-meta text-muted-foreground">
                {[item.fileName ?? "No file", item.sizeLabel, item.usedLabel].filter(Boolean).join(" · ")}
              </p>
            </div>
            {item.hasFile ? (
              <Button variant="ghost" size="xs" className="text-muted-foreground hover:text-foreground" onClick={() => onOpen(item.id)}>
                Open <ExternalLink />
              </Button>
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" aria-label={`More actions for ${item.label}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {!item.isDefault ? <DropdownMenuItem onClick={() => onSetDefault(item.id)}>Make default</DropdownMenuItem> : null}
                <DropdownMenuItem onClick={() => onRename(item.id)}>Rename</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-danger"
              aria-label={`Delete ${item.label}`}
              title="Delete"
              onClick={() => setPendingDelete(item)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>

      <Dialog open={pendingDelete != null} onOpenChange={(open) => (!open ? setPendingDelete(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{pendingDelete?.label}”?</DialogTitle>
            <DialogDescription>
              The PDF is removed from your private storage and can't be undone. Applications that used it keep their record.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (pendingDelete) onDelete(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              Delete CV
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
