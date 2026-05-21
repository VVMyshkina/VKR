package handler

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/gorilla/mux"
	"golang.org/x/oauth2"
	"petelka/internal/config"
	"petelka/internal/logger"
	"petelka/internal/models"
	"petelka/internal/service"
)

// OAuthHandler обрабатывает OAuth-авторизацию и управление привязанными провайдерами.
type OAuthHandler struct {
	oauthSvc *service.OAuthService
	userSvc  *service.UserService
	oauthCfg *config.OAuthConfig
	log      *logger.Logger
}

// NewOAuthHandler создаёт новый OAuthHandler.
func NewOAuthHandler(
	oauthSvc *service.OAuthService,
	userSvc *service.UserService,
	oauthCfg *config.OAuthConfig,
	log *logger.Logger,
) *OAuthHandler {
	return &OAuthHandler{oauthSvc: oauthSvc, userSvc: userSvc, oauthCfg: oauthCfg, log: log}
}

// ═══════════════════════════════════════════════════════════
// Google
// ═══════════════════════════════════════════════════════════

// GoogleRedirect godoc
// @Summary Редирект на Google OAuth
// @Tags auth
// @Success 302 "Redirect"
// @Router /auth/google [get]
func (h *OAuthHandler) GoogleRedirect(w http.ResponseWriter, r *http.Request) {
	h.redirect(w, r, h.oauthCfg.Google, "google")
}

// GoogleCallback godoc
// @Summary Callback Google OAuth
// @Tags auth
// @Success 302 "Redirect to frontend with token"
// @Router /auth/google/callback [get]
func (h *OAuthHandler) GoogleCallback(w http.ResponseWriter, r *http.Request) {
	if h.oauthCfg.Google == nil {
		http.Error(w, "Google OAuth is not configured", http.StatusNotImplemented)
		return
	}
	token, ok := h.exchangeCode(w, r, h.oauthCfg.Google)
	if !ok {
		return
	}
	info, err := fetchGoogleUserInfo(r.Context(), h.oauthCfg.Google.Config, token)
	if err != nil {
		h.log.Errorf("GoogleCallback: fetch user info: %v", err)
		http.Error(w, "Failed to fetch user info", http.StatusInternalServerError)
		return
	}
	h.finishOAuth(w, r, "google", info.Sub, info.Email, info.Name)
}

// ═══════════════════════════════════════════════════════════
// Яндекс
// ═══════════════════════════════════════════════════════════

// YandexRedirect godoc
// @Summary Редирект на Яндекс OAuth
// @Tags auth
// @Success 302 "Redirect"
// @Router /auth/yandex [get]
func (h *OAuthHandler) YandexRedirect(w http.ResponseWriter, r *http.Request) {
	h.redirect(w, r, h.oauthCfg.Yandex, "yandex")
}

// YandexCallback godoc
// @Summary Callback Яндекс OAuth
// @Tags auth
// @Success 302 "Redirect to frontend with token"
// @Router /auth/yandex/callback [get]
func (h *OAuthHandler) YandexCallback(w http.ResponseWriter, r *http.Request) {
	if h.oauthCfg.Yandex == nil {
		http.Error(w, "Yandex OAuth is not configured", http.StatusNotImplemented)
		return
	}
	token, ok := h.exchangeCode(w, r, h.oauthCfg.Yandex)
	if !ok {
		return
	}
	info, err := fetchYandexUserInfo(token.AccessToken)
	if err != nil {
		h.log.Errorf("YandexCallback: fetch user info: %v", err)
		http.Error(w, "Failed to fetch user info", http.StatusInternalServerError)
		return
	}
	h.finishOAuth(w, r, "yandex", info.ID, info.DefaultEmail, info.RealName)
}

// ═══════════════════════════════════════════════════════════
// ВКонтакте
// ═══════════════════════════════════════════════════════════

// VKRedirect godoc
// @Summary Редирект на ВКонтакте OAuth
// @Tags auth
// @Success 302 "Redirect"
// @Router /auth/vk [get]
func (h *OAuthHandler) VKRedirect(w http.ResponseWriter, r *http.Request) {
	h.redirect(w, r, h.oauthCfg.VK, "vk")
}

// VKCallback godoc
// @Summary Callback ВКонтакте OAuth
// @Tags auth
// @Success 302 "Redirect to frontend with token"
// @Router /auth/vk/callback [get]
func (h *OAuthHandler) VKCallback(w http.ResponseWriter, r *http.Request) {
	if h.oauthCfg.VK == nil {
		http.Error(w, "VK OAuth is not configured", http.StatusNotImplemented)
		return
	}
	token, ok := h.exchangeCode(w, r, h.oauthCfg.VK)
	if !ok {
		return
	}

	// VK возвращает email и user_id прямо в теле ответа токена
	email, _ := token.Extra("email").(string)
	userIDFloat, _ := token.Extra("user_id").(float64)
	if userIDFloat == 0 {
		http.Error(w, "VK did not return user_id", http.StatusInternalServerError)
		return
	}
	if email == "" {
		http.Error(w, "VK did not return email. Make sure the user granted email permission", http.StatusBadRequest)
		return
	}

	vkUserID := fmt.Sprintf("%.0f", userIDFloat)
	name, err := fetchVKUserName(r.Context(), h.oauthCfg.VK.Config, token, vkUserID)
	if err != nil {
		h.log.Warningf("VKCallback: failed to fetch VK name, using email prefix: %v", err)
		name = strings.Split(email, "@")[0]
	}

	h.finishOAuth(w, r, "vk", vkUserID, email, name)
}

// ═══════════════════════════════════════════════════════════
// Mail.ru
// ═══════════════════════════════════════════════════════════

// MailRuRedirect godoc
// @Summary Редирект на Mail.ru OAuth
// @Tags auth
// @Success 302 "Redirect"
// @Router /auth/mailru [get]
func (h *OAuthHandler) MailRuRedirect(w http.ResponseWriter, r *http.Request) {
	h.redirect(w, r, h.oauthCfg.MailRu, "mailru")
}

// MailRuCallback godoc
// @Summary Callback Mail.ru OAuth
// @Tags auth
// @Success 302 "Redirect to frontend with token"
// @Router /auth/mailru/callback [get]
func (h *OAuthHandler) MailRuCallback(w http.ResponseWriter, r *http.Request) {
	if h.oauthCfg.MailRu == nil {
		http.Error(w, "Mail.ru OAuth is not configured", http.StatusNotImplemented)
		return
	}
	token, ok := h.exchangeCode(w, r, h.oauthCfg.MailRu)
	if !ok {
		return
	}
	info, err := fetchMailRuUserInfo(r.Context(), h.oauthCfg.MailRu.Config, token)
	if err != nil {
		h.log.Errorf("MailRuCallback: fetch user info: %v", err)
		http.Error(w, "Failed to fetch user info", http.StatusInternalServerError)
		return
	}
	h.finishOAuth(w, r, "mailru", info.ID, info.Email, info.Name)
}

// ═══════════════════════════════════════════════════════════
// Управление привязанными провайдерами (protected routes)
// ═══════════════════════════════════════════════════════════

// GetLinkedProviders godoc
// @Summary Список привязанных OAuth-провайдеров
// @Description Возвращает все OAuth-провайдеры, привязанные к текущему пользователю
// @Tags me
// @Produce json
// @Success 200 {array} models.OAuthAccount
// @Failure 401 {string} string "Unauthorized"
// @Security ApiKeyAuth
// @Router /me/oauth [get]
func (h *OAuthHandler) GetLinkedProviders(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value(UserIDKey).(int)
	if !ok {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	accounts, err := h.oauthSvc.GetLinkedProviders(r.Context(), userID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if accounts == nil {
		accounts = []*models.OAuthAccount{}
	}

	_ = json.NewEncoder(w).Encode(accounts)
}

// UnlinkProvider godoc
// @Summary Отвязать OAuth-провайдера
// @Description Удаляет привязку конкретного OAuth-провайдера от аккаунта пользователя
// @Tags me
// @Param provider path string true "Провайдер (google, yandex, vk, mailru)"
// @Success 204 "No Content"
// @Failure 400 {string} string "Cannot unlink last login method"
// @Failure 404 {string} string "Provider not linked"
// @Failure 401 {string} string "Unauthorized"
// @Security ApiKeyAuth
// @Router /me/oauth/{provider} [delete]
func (h *OAuthHandler) UnlinkProvider(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value(UserIDKey).(int)
	if !ok {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	provider := mux.Vars(r)["provider"]
	if !isValidProvider(provider) {
		http.Error(w, "Unknown provider. Allowed: google, yandex, vk, mailru", http.StatusBadRequest)
		return
	}

	if err := h.oauthSvc.UnlinkProvider(r.Context(), userID, provider); err != nil {
		if strings.Contains(err.Error(), "not linked") {
			http.Error(w, err.Error(), http.StatusNotFound)
			return
		}
		if strings.Contains(err.Error(), "cannot unlink") {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

// SetPassword godoc
// @Summary Установить или сменить пароль
// @Description Устанавливает пароль для пользователя (в т.ч. для OAuth-пользователей без пароля).
//
//	Если пароль уже есть — требуется current_password.
//
// @Tags me
// @Accept json
// @Param body body object true "current_password (если уже есть), new_password"
// @Success 204 "No Content"
// @Failure 400 {string} string "Bad request"
// @Failure 401 {string} string "Unauthorized"
// @Security ApiKeyAuth
// @Router /me/password [put]
func (h *OAuthHandler) SetPassword(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value(UserIDKey).(int)
	if !ok {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	var req struct {
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	if req.NewPassword == "" {
		http.Error(w, "new_password is required", http.StatusBadRequest)
		return
	}

	// Если у пользователя уже есть пароль — требуем текущий
	hasPass, err := h.oauthSvc.UserHasPassword(r.Context(), userID)
	if err != nil {
		http.Error(w, "Internal server error", http.StatusInternalServerError)
		return
	}
	if hasPass && req.CurrentPassword == "" {
		http.Error(w, "current_password is required to change existing password", http.StatusBadRequest)
		return
	}

	if err := h.userSvc.SetPassword(r.Context(), userID, req.CurrentPassword, req.NewPassword); err != nil {
		if err.Error() == "current password is incorrect" {
			http.Error(w, err.Error(), http.StatusUnauthorized)
			return
		}
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

// ═══════════════════════════════════════════════════════════
// Вспомогательные методы
// ═══════════════════════════════════════════════════════════

// redirect — общий редирект на OAuth-провайдера с генерацией state.
func (h *OAuthHandler) redirect(w http.ResponseWriter, r *http.Request, prov *config.OAuthProviderConfig, name string) {
	if prov == nil {
		http.Error(w, fmt.Sprintf("%s OAuth is not configured", name), http.StatusNotImplemented)
		return
	}
	state, err := h.oauthSvc.GenerateState(r.Context())
	if err != nil {
		h.log.Errorf("%sRedirect: generate state: %v", name, err)
		http.Error(w, "Internal server error", http.StatusInternalServerError)
		return
	}
	http.Redirect(w, r, prov.Config.AuthCodeURL(state, oauth2.AccessTypeOnline), http.StatusTemporaryRedirect)
}

// exchangeCode — общая валидация state и обмен code на token.
func (h *OAuthHandler) exchangeCode(w http.ResponseWriter, r *http.Request, prov *config.OAuthProviderConfig) (*oauth2.Token, bool) {
	if err := h.oauthSvc.ValidateState(r.Context(), r.URL.Query().Get("state")); err != nil {
		h.log.Warningf("exchangeCode: invalid state: %v", err)
		http.Error(w, "Invalid state parameter", http.StatusBadRequest)
		return nil, false
	}
	code := r.URL.Query().Get("code")
	if code == "" {
		http.Error(w, "Missing code parameter", http.StatusBadRequest)
		return nil, false
	}
	token, err := prov.Config.Exchange(r.Context(), code)
	if err != nil {
		h.log.Errorf("exchangeCode: token exchange: %v", err)
		http.Error(w, "Failed to exchange OAuth code", http.StatusInternalServerError)
		return nil, false
	}
	return token, true
}

// finishOAuth — FindOrCreate пользователя, выдаёт JWT, редиректит на фронтенд.
func (h *OAuthHandler) finishOAuth(w http.ResponseWriter, r *http.Request, provider, providerUserID, email, name string) {
	user, err := h.oauthSvc.FindOrCreate(r.Context(), provider, providerUserID, email, name)
	if err != nil {
		h.log.Errorf("finishOAuth [%s]: %v", provider, err)
		http.Error(w, "Failed to authenticate user", http.StatusInternalServerError)
		return
	}
	jwtStr, err := issueJWT(user.ID, user.Email, user.Role)
	if err != nil {
		h.log.Errorf("finishOAuth [%s]: issue JWT: %v", provider, err)
		http.Error(w, "Failed to issue token", http.StatusInternalServerError)
		return
	}
	http.Redirect(w, r,
		fmt.Sprintf("%s/auth/callback?token=%s", h.oauthCfg.FrontendURL, jwtStr),
		http.StatusTemporaryRedirect,
	)
}

// issueJWT создаёт JWT токен (24 ч) — тот же формат, что и /auth/login.
func issueJWT(userID int, email, role string) (string, error) {
	claims := &Claims{
		UserID: userID,
		Email:  email,
		Role:   role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Issuer:    "online-store",
		},
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(jwtKey)
}

func isValidProvider(p string) bool {
	switch p {
	case "google", "yandex", "vk", "mailru":
		return true
	}
	return false
}

// ═══════════════════════════════════════════════════════════
// Получение данных пользователя от провайдеров
// ═══════════════════════════════════════════════════════════

// --- Google ---

type googleUserInfo struct {
	Sub   string `json:"sub"`
	Email string `json:"email"`
	Name  string `json:"name"`
}

func fetchGoogleUserInfo(ctx context.Context, cfg *oauth2.Config, token *oauth2.Token) (*googleUserInfo, error) {
	client := cfg.Client(ctx, token)
	resp, err := client.Get("https://www.googleapis.com/oauth2/v3/userinfo")
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	var info googleUserInfo
	if err := json.Unmarshal(body, &info); err != nil {
		return nil, err
	}
	if info.Email == "" {
		return nil, fmt.Errorf("google did not return email")
	}
	return &info, nil
}

// --- Яндекс ---
// Яндекс использует ?oauth_token=<token> т.к. принимает не только Bearer.

type yandexUserInfo struct {
	ID           string `json:"id"`
	DefaultEmail string `json:"default_email"`
	RealName     string `json:"real_name"`
	DisplayName  string `json:"display_name"`
}

func fetchYandexUserInfo(accessToken string) (*yandexUserInfo, error) {
	url := fmt.Sprintf("https://login.yandex.ru/info?format=json&oauth_token=%s", accessToken)
	resp, err := http.Get(url) //nolint:noctx
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	var info yandexUserInfo
	if err := json.Unmarshal(body, &info); err != nil {
		return nil, err
	}
	if info.DefaultEmail == "" {
		return nil, fmt.Errorf("yandex did not return email")
	}
	if info.RealName == "" {
		info.RealName = info.DisplayName
	}
	return &info, nil
}

// --- ВКонтакте ---
// VK возвращает email в теле токена, имя — через users.get.

type vkUsersGetResponse struct {
	Response []struct {
		ID         int    `json:"id"`
		FirstName  string `json:"first_name"`
		LastName   string `json:"last_name"`
		ScreenName string `json:"screen_name"`
	} `json:"response"`
}

func fetchVKUserName(ctx context.Context, cfg *oauth2.Config, token *oauth2.Token, userID string) (string, error) {
	client := cfg.Client(ctx, token)
	url := fmt.Sprintf("https://api.vk.com/method/users.get?user_ids=%s&v=5.131&access_token=%s",
		userID, token.AccessToken)
	resp, err := client.Get(url)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	var data vkUsersGetResponse
	if err := json.Unmarshal(body, &data); err != nil || len(data.Response) == 0 {
		return "", fmt.Errorf("failed to parse VK users.get response")
	}
	u := data.Response[0]
	name := strings.TrimSpace(u.FirstName + " " + u.LastName)
	if name == "" {
		name = u.ScreenName
	}
	return name, nil
}

// --- Mail.ru ---

type mailRuUserInfo struct {
	ID    string `json:"id"`
	Email string `json:"email"`
	Name  string `json:"name"`
}

func fetchMailRuUserInfo(ctx context.Context, cfg *oauth2.Config, token *oauth2.Token) (*mailRuUserInfo, error) {
	client := cfg.Client(ctx, token)
	resp, err := client.Get(fmt.Sprintf("https://oauth.mail.ru/userinfo?access_token=%s", token.AccessToken))
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	var info mailRuUserInfo
	if err := json.Unmarshal(body, &info); err != nil {
		return nil, err
	}
	if info.Email == "" {
		return nil, fmt.Errorf("mail.ru did not return email")
	}
	return &info, nil
}

