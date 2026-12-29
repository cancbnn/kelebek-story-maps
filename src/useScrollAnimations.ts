import { useEffect, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Sayfa kaydırma hareketine bağlı GSAP ScrollTrigger animasyonları.
 * Tercih edilen hareket azaltma ayarını (prefers-reduced-motion) dikkate alır.
 */
export function useScrollAnimations(scopeRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = scopeRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        // 1) Üst başlık altındaki kaydırma ilerleme çubuğu
        const progressBar = document.querySelector<HTMLElement>(".scroll-progress-bar");
        if (progressBar) {
          gsap.to(progressBar, {
            scaleX: 1,
            ease: "none",
            scrollTrigger: {
              start: 0,
              end: "max",
              scrub: 0.2,
            },
          });
        }

        // 2) Tehditler bölümü (#tehditler)
        const threatsHeading = root.querySelector("#threats-heading");
        if (threatsHeading) {
          gsap.from(threatsHeading, {
            opacity: 0,
            y: 28,
            duration: 0.75,
            ease: "power3.out",
            scrollTrigger: {
              trigger: threatsHeading,
              start: "top 88%",
              toggleActions: "play none none reverse",
            },
          });
        }

        root
          .querySelectorAll<HTMLElement>("#tehditler .editorial-stack-row")
          .forEach((row) => {
            const copyItems = row.querySelectorAll(".editorial-copy-block > *");
            if (copyItems.length > 0) {
              gsap.from(copyItems, {
                opacity: 0,
                y: 22,
                stagger: 0.08,
                duration: 0.65,
                ease: "power2.out",
                scrollTrigger: {
                  trigger: row,
                  start: "top 86%",
                  toggleActions: "play none none reverse",
                },
              });
            }
            const mediaStage = row.querySelector(
              ".swipe-stage, .conservation-photo-frame",
            );
            if (mediaStage) {
              gsap.from(mediaStage, {
                opacity: 0,
                y: 28,
                scale: 0.965,
                duration: 0.75,
                ease: "power3.out",
                scrollTrigger: {
                  trigger: row,
                  start: "top 86%",
                  toggleActions: "play none none reverse",
                },
              });
            }
          });

        // 3) Yayılım Haritası (#harita-ozniteli) — Leaflet etkileşimi için transform temizlenir
        const mapHeading = root.querySelector("#harita-ozniteli h2");
        if (mapHeading) {
          gsap.from(mapHeading, {
            opacity: 0,
            y: 26,
            duration: 0.7,
            ease: "power3.out",
            scrollTrigger: {
              trigger: mapHeading,
              start: "top 88%",
              toggleActions: "play none none reverse",
            },
          });
        }

        const mapFrame = root.querySelector("#harita-ozniteli .arcgis-frame");
        if (mapFrame) {
          gsap.from(mapFrame, {
            opacity: 0,
            y: 28,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: mapFrame,
              start: "top 88%",
              once: true,
            },
          });
        }

        // 4) Koruma bölümü (#neler-yapilabilir) + paralaks fotoğraflar
        const consHeading = root.querySelector("#conservation-heading");
        if (consHeading) {
          gsap.from(consHeading, {
            opacity: 0,
            y: 28,
            duration: 0.75,
            ease: "power3.out",
            scrollTrigger: {
              trigger: consHeading,
              start: "top 88%",
              toggleActions: "play none none reverse",
            },
          });
        }

        root
          .querySelectorAll<HTMLElement>("#neler-yapilabilir .editorial-stack-row")
          .forEach((row) => {
            const copyItems = row.querySelectorAll(".editorial-copy-block > *");
            if (copyItems.length > 0) {
              gsap.from(copyItems, {
                opacity: 0,
                y: 22,
                stagger: 0.08,
                duration: 0.65,
                ease: "power2.out",
                scrollTrigger: {
                  trigger: row,
                  start: "top 86%",
                  toggleActions: "play none none reverse",
                },
              });
            }
            const frame = row.querySelector(".conservation-photo-frame");
            if (frame) {
              gsap.from(frame, {
                opacity: 0,
                y: 28,
                scale: 0.965,
                duration: 0.75,
                ease: "power3.out",
                scrollTrigger: {
                  trigger: row,
                  start: "top 86%",
                  toggleActions: "play none none reverse",
                },
              });
              const img = frame.querySelector(".conservation-photo-img");
              if (img) {
                gsap.fromTo(
                  img,
                  { yPercent: -6, scale: 1.12 },
                  {
                    yPercent: 6,
                    scale: 1.12,
                    ease: "none",
                    scrollTrigger: {
                      trigger: frame,
                      start: "top bottom",
                      end: "bottom top",
                      scrub: 0.5,
                    },
                  },
                );
              }
            }
          });

        const motto = root.querySelector(".conservation-motto");
        if (motto) {
          gsap.from(motto, {
            opacity: 0,
            y: 24,
            duration: 0.85,
            ease: "power3.out",
            scrollTrigger: {
              trigger: motto,
              start: "top 88%",
              toggleActions: "play none none reverse",
            },
          });
        }

        const cta = root.querySelector(".conservation-cta");
        if (cta) {
          gsap.from(cta, {
            opacity: 0,
            y: 16,
            duration: 0.55,
            ease: "power2.out",
            scrollTrigger: {
              trigger: cta,
              start: "top 92%",
              toggleActions: "play none none reverse",
            },
          });
        }

        // 5) 3B Yaşam Alanı (#sahne-3b) — WebGL/tam ekran konumlaması için transform temizlenir
        const explorerTitle = root.querySelector("#sahne-3b .explorer-topbar h2");
        if (explorerTitle) {
          gsap.from(explorerTitle, {
            opacity: 0,
            y: 22,
            duration: 0.7,
            ease: "power3.out",
            scrollTrigger: {
              trigger: explorerTitle,
              start: "top 90%",
              toggleActions: "play none none reverse",
            },
          });
        }

        const explorerFrame = root.querySelector("#sahne-3b .unified-explorer-frame");
        if (explorerFrame) {
          gsap.from(explorerFrame, {
            opacity: 0,
            y: 30,
            scale: 0.97,
            duration: 0.85,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: explorerFrame,
              start: "top 88%",
              once: true,
            },
          });
        }

        // 6) Kelebek Sergisi (.butterfly-showcase)
        const showcaseHeader = root.querySelector(".butterfly-showcase header");
        if (showcaseHeader) {
          gsap.from(showcaseHeader, {
            opacity: 0,
            y: 24,
            duration: 0.7,
            ease: "power3.out",
            scrollTrigger: {
              trigger: showcaseHeader,
              start: "top 88%",
              toggleActions: "play none none reverse",
            },
          });
        }

        const showcaseGallery = root.querySelector(".butterfly-showcase .showcase-gallery");
        if (showcaseGallery) {
          gsap.from(showcaseGallery, {
            opacity: 0,
            y: 28,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: showcaseGallery,
              start: "top 88%",
              once: true,
            },
          });
        }

        // 7) Footer (#bitis)
        const footerLinks = root.querySelector("#bitis .closing-links");
        if (footerLinks) {
          gsap.from(footerLinks, {
            opacity: 0,
            y: 18,
            duration: 0.65,
            ease: "power2.out",
            scrollTrigger: {
              trigger: "#bitis",
              start: "top 96%",
              toggleActions: "play none none reverse",
            },
          });
        }
      }, root);

      return () => ctx.revert();
    });

    const onLoad = () => ScrollTrigger.refresh();
    const timer = window.setTimeout(() => ScrollTrigger.refresh(), 400);
    window.addEventListener("load", onLoad);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", onLoad);
      mm.revert();
    };
  }, [scopeRef]);
}
