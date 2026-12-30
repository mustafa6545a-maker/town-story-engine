"use client";
/* Private photos are served by an authenticated route, so the image optimiser must not cache them. */
/* eslint-disable @next/next/no-img-element */
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export function PhotoViewer({ ids }: { ids: string[] }) {
  return (
    <ul className="grid grid-cols-3 gap-2 p-5">
      {ids.map((id, i) => (
        <li key={id}>
          <Dialog.Root>
            <Dialog.Trigger className="block aspect-square w-full cursor-pointer overflow-hidden rounded-md border border-line">
              <img src={`/api/photos/${id}`} alt={`Job photo ${i + 1}`} loading="lazy" className="size-full object-cover" />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-black/85" />
              <Dialog.Content aria-describedby={undefined} className="fixed inset-4 z-50 flex flex-col items-center justify-center">
                <Dialog.Title className="sr-only">Job photo {i + 1}</Dialog.Title>
                <Dialog.Close aria-label="Close photo" className="absolute right-0 top-0 grid size-11 cursor-pointer place-items-center rounded-md bg-raised"><X className="size-5" /></Dialog.Close>
                <img src={`/api/photos/${id}`} alt={`Job photo ${i + 1}`} className="max-h-full max-w-full rounded-lg object-contain" />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </li>
      ))}
    </ul>
  );
}
