import { DrivingDemo } from "@/features/learn-ii-drive/driving-demo";
import { reviewAccessConfigured } from "@/features/auth/review";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";

export default function Home() {
  const portalReady = driveStoreConfigured() && Boolean(process.env.NEXTAUTH_SECRET) &&
    Boolean(process.env.NEXT_PUBLIC_API_URL || reviewAccessConfigured());
  return <DrivingDemo portalReady={portalReady} />;
}
