# Hotspot Lagbe — LuCI app Makefile (OpenWrt package)
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-hotspotlagbe
PKG_VERSION:=1.0.0
PKG_RELEASE:=1
PKG_LICENSE:=MIT

LUCI_TITLE:=Hotspot Lagbe — community Wi-Fi sharing agent
LUCI_DEPENDS:=+luci +hotspot-lagbe-agent
LUCI_PKGARCH:=all

define Package/$(PKG_NAME)/description
  LuCI app for the Hotspot Lagbe firmware agent (claim code, live status,
  share limits). Part of the Hotspot Lagbe custom OpenWrt firmware.
endef

define Build/Prepare
	$(INSTALL_DIR) $(1)/usr/lib/lua/luci/controller
	$(CP) ./root/usr/lib/lua/luci/controller/* $(1)/usr/lib/lua/luci/controller/
endef

$(eval $(call BuildPackage,$(PKG_NAME)))
