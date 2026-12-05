/** Returns when a share is handed off or a browser download is requested. */
export async function exportFile(raw: string, at: number) {
  const name =
      "fluency-backup-" + new Date(at).toISOString().slice(0, 10) + ".json",
    file = new File([raw], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Fluency backup" });
      return;
    } catch (e) {
      if (e && typeof e === "object" && "name" in e && e.name === "AbortError")
        throw e;
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const a = document.createElement("a");
    a.download = name;
    a.href = url;
    a.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
