package handler

import (
	"encoding/json"
	"encoding/xml"
	"net/http"
	"petelka/internal/service"
	"strconv"
)

type SEOHandler struct {
	productService  *service.ProductService
	categoryService *service.CategoryService
}

func NewSEOHandler(productService *service.ProductService, categoryService *service.CategoryService) *SEOHandler {
	return &SEOHandler{
		productService:  productService,
		categoryService: categoryService,
	}
}

type seoRoute struct {
	Path    string `json:"path"`
	LastMod string `json:"lastmod,omitempty"`
}

type urlSet struct {
	XMLName xml.Name `xml:"urlset"`
	Xmlns   string   `xml:"xmlns,attr"`
	URLs    []urlTag `xml:"url"`
}

type urlTag struct {
	Loc     string `xml:"loc"`
	LastMod string `xml:"lastmod,omitempty"`
}

func (h *SEOHandler) ListRoutes(w http.ResponseWriter, r *http.Request) {
	routes, err := h.collectRoutes(r)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(routes)
}

func (h *SEOHandler) Sitemap(w http.ResponseWriter, r *http.Request) {
	routes, err := h.collectRoutes(r)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	baseURL := "https://" + r.Host
	sitemap := urlSet{
		Xmlns: "http://www.sitemaps.org/schemas/sitemap/0.9",
	}

	for _, route := range routes {
		sitemap.URLs = append(sitemap.URLs, urlTag{
			Loc:     baseURL + route.Path,
			LastMod: route.LastMod,
		})
	}

	w.Header().Set("Content-Type", "application/xml")
	_ = xml.NewEncoder(w).Encode(sitemap)
}

func (h *SEOHandler) collectRoutes(r *http.Request) ([]seoRoute, error) {
	categories, err := h.categoryService.ListCategories(r.Context())
	if err != nil {
		return nil, err
	}
	products, err := h.productService.ListProducts(r.Context())
	if err != nil {
		return nil, err
	}

	routes := []seoRoute{
		{Path: "/"},
		{Path: "/contact-info"},
		{Path: "/order-info"},
		{Path: "/yarn"},
	}

	for _, category := range categories {
		routes = append(routes, seoRoute{
			Path:    "/category/" + category.Slug + "-" + strconv.Itoa(category.ID),
			LastMod: category.UpdatedAt,
		})
	}

	for _, product := range products {
		routes = append(routes, seoRoute{
			Path:    "/product/" + product.Slug + "-" + strconv.Itoa(product.ID),
			LastMod: product.UpdatedAt,
		})
	}

	return routes, nil
}
