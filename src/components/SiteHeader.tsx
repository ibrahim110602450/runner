import { Link } from "@tanstack/react-router";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useEffect, useState } from "react";
import { Menu } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetHeader,
  SheetTitle,
  SheetClose,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

function ClientWalletButton() {
  const [mounted, setMounted] = useState(false);
  const { connected } = useWallet();
  useEffect(() => setMounted(true), []);
  if (!mounted) return <span suppressHydrationWarning />;
  // When not connected, force the "Connect Wallet" label. When connected,
  // let WalletMultiButton render its own label (truncated address / Connected).
  return connected ? <WalletMultiButton /> : <WalletMultiButton>Connect Wallet</WalletMultiButton>;
}

export function SiteHeader() {
  const { connected } = useWallet();
  const [open, setOpen] = useState(false);

  const navLinks = (
    <>
      <Link to="/" activeProps={{ className: "text-foreground" }} activeOptions={{ exact: true }} className="text-muted-foreground hover:text-foreground">Home</Link>
      <Link to="/how-it-works" activeProps={{ className: "text-foreground" }} className="text-muted-foreground hover:text-foreground">How it works</Link>
      <Link to="/game" activeProps={{ className: "text-foreground" }} className="text-muted-foreground hover:text-foreground">Play</Link>
      <Link to="/payouts" activeProps={{ className: "text-foreground" }} className="text-muted-foreground hover:text-foreground">Payouts</Link>
      {connected && (
        <Link to="/inventory" activeProps={{ className: "text-foreground" }} className="text-muted-foreground hover:text-foreground">Inventory</Link>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-3 sm:px-4">
        <Link to="/" className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
          <span className="inline-block h-3 w-3 shrink-0 rounded-sm bg-primary" />
          <span className="truncate font-mono text-xs font-bold tracking-widest sm:text-sm">SPEEDRUN TO IB</span>
        </Link>

        {/* Desktop nav */}
        <nav className="ml-auto hidden items-center gap-4 text-sm sm:flex">
          {navLinks}
          <ClientWalletButton />
        </nav>

        {/* Mobile: wallet + hamburger */}
        <div className="flex shrink-0 items-center gap-2 sm:hidden">
          <div className="scale-90 origin-right">
            <ClientWalletButton />
          </div>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-64">
              <SheetHeader>
                <SheetTitle className="font-mono tracking-widest">MENU</SheetTitle>
              </SheetHeader>
              <nav className="mt-6 flex flex-col gap-4 text-base" onClick={() => setOpen(false)}>
                {navLinks}
              </nav>
              <SheetClose className="sr-only">Close</SheetClose>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
