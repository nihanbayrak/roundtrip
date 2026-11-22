// Pantry: a fictional app for the Roundtrip demo. Not a real product.
import { Header, List, Spinner, Status } from "../ui";
import { useSync } from "../sync";

export default function PantryScreen() {
  const { items, syncing, lastSynced } = useSync();
  return (
    <>
      <Header title="Your pantry" />
      {syncing ? <Status><Spinner /> Syncing your pantry…</Status> : <Status>Last synced {lastSynced}</Status>}
      <List title="Expiring soon" items={items.filter((i) => i.expiresInDays <= 3)} />
      <List title="Everything else" items={items.filter((i) => i.expiresInDays > 3)} />
    </>
  );
}
