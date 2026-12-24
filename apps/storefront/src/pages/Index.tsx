import { Link } from "react-router-dom";
import Header from "./_components/Header.tsx";
import Footer from "./_components/Footer.tsx";
import FeaturedProducts from "./_components/FeaturedProducts.tsx";
import FeaturedCategories from "./_components/FeaturedCategories.tsx";
import Lookbook from "./_components/Lookbook.tsx";
import Newsletter from "./_components/Newsletter.tsx";
import { Button } from "@labi/shared/components/ui/button";

export default function Index() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px]">
        <section className="max-w-6xl mx-auto px-4 py-20 text-center">
          <p
            className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Labi Africa
          </p>
          <h1
            className="text-5xl md:text-6xl font-light mt-3"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            Heritage craft, made for now
          </h1>
          <p className="text-sm text-muted-foreground mt-4 max-w-xl mx-auto">
            Hand-printed ankara, woven aso-oke and tailored pieces, produced in
            our own studios and delivered across the countries we serve.
          </p>
          <div className="flex justify-center gap-3 mt-8">
            <Button
              asChild
              className="h-11 px-6 text-[10px] uppercase tracking-[0.2em]"
            >
              <Link to="/shop">Shop the collection</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-11 px-6 text-[10px] uppercase tracking-[0.2em]"
            >
              <Link to="/custom-order">Commission a piece</Link>
            </Button>
          </div>
        </section>
        <FeaturedProducts />
        <FeaturedCategories />
        <Lookbook />
        <Newsletter />
      </main>
      <Footer />
    </div>
  );
}
