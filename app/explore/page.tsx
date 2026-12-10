import type { Metadata } from "next";
import { Explorer } from "../../components/explorer";

export const metadata: Metadata = { title: "Knowledge explorer | IndusSeer" };

export default function Explore() {
  return <Explorer />;
}
