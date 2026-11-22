// Pantry: a fictional app for the Roundtrip demo. Not a real product.
import { Camera, Header, Banner, Button } from "../ui";
import { useScanner } from "../scanner";

export default function ScanScreen() {
  const { error, retry } = useScanner();
  return (
    <>
      <Header title="Scan a product" />
      <Camera />
      {error && <Banner tone="error">Couldn't read this barcode</Banner>}
      {error && <Button onPress={retry}>Tap to try again</Button>}
    </>
  );
}
