// Pantry: a fictional app for the Roundtrip demo. Not a real product.
// Build 43: failed reads retry on their own; the error banner and button are gone.
import { Camera, Header, Hint } from "../ui";
import { useScanner } from "../scanner";

export default function ScanScreen() {
  const { retrying } = useScanner({ autoRetry: true });
  return (
    <>
      <Header title="Scan a product" />
      <Camera />
      {retrying && <Hint>Hold steady, scanning again…</Hint>}
    </>
  );
}
