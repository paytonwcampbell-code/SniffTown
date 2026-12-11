import { type ReactNode, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import NotFound from '@/pages/not-found';
import { Navbar } from '@/components/navbar';
import { Footer } from '@/components/footer';

import Home from '@/pages/home';
import Auth from '@/pages/auth';
import Pack from '@/pages/pack';
import ParkPack from '@/pages/park';
import NewDog from '@/pages/dogs/new';
import EditDog from '@/pages/dogs/edit';
import DogProfile from '@/pages/dogs/profile';
import Messages from '@/pages/messages';
import { DeleteAccount, Privacy, Terms } from '@/pages/legal';
import AuthVerified, { isVerificationReturn } from '@/pages/auth-verified';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

// Supabase returns members from the verification email to its configured Site
// URL, which may be any page. Route those returns to the verified page so the
// new session is picked up instead of being silently ignored.
function VerificationReturnRedirect() {
  const [pathname, setLocation] = useLocation();
  useEffect(() => {
    if (pathname !== "/auth/verified" && isVerificationReturn(window.location.hash, window.location.search)) {
      setLocation(`/auth/verified${window.location.search}${window.location.hash}`, { replace: true });
    }
  }, [pathname, setLocation]);
  return null;
}

function ScrollToTop() {
  const [pathname] = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Router() {
  return (
    <div className="flex flex-col min-h-[100dvh]">
      <Navbar />
      <main className="flex-1">
        <RoutedErrorBoundary>
          <Switch>
            <Route path="/" component={Home} />
            <Route path="/auth/verified" component={AuthVerified} />
            <Route path="/auth" component={Auth} />
            <Route path="/pack" component={Pack} />
            <Route path="/parks/:parkId" component={ParkPack} />
            <Route path="/dogs/new" component={NewDog} />
            <Route path="/dogs/edit" component={EditDog} />
            <Route path="/dogs/:dogId" component={DogProfile} />
            <Route path="/messages" component={Messages} />
            <Route path="/privacy" component={Privacy} />
            <Route path="/terms" component={Terms} />
            <Route path="/delete-account" component={DeleteAccount} />
            <Route component={NotFound} />
          </Switch>
        </RoutedErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <ScrollToTop />
          <VerificationReturnRedirect />
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
