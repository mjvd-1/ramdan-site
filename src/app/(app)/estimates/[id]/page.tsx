"use client";

import { useParams } from "next/navigation";
import Editor from "@/components/estimate/editor";

export default function EstimatePage() {
  const { id } = useParams<{ id: string }>();
  return <Editor key={id} id={id} />;
}
