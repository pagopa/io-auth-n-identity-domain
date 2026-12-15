module "ioweb_auth_service" {
  source = "../modules/ioweb_auth"

  prefix         = local.prefix
  env_short      = local.env_short
  location       = local.location
  location_short = local.location_short
  domain         = local.domain
  tags           = local.tags

  action_group_id     = azurerm_monitor_action_group.error_action_group.id
  resource_group_name = data.azurerm_resource_group.main_resource_group.name
  subscription_id     = data.azurerm_subscription.current.subscription_id

  virtual_network_id                   = data.azurerm_virtual_network.itn_common.id
  private_dns_zone_resource_group_name = data.azurerm_resource_group.rg_common.name

  log_analytics_workspace_id = data.azurerm_log_analytics_workspace.common_law.id
  application_insights = {
    id                = data.azurerm_application_insights.application_insights.id
    connection_string = data.azurerm_application_insights.application_insights.connection_string
  }
  key_vault = module.key_vaults.auth

  allowed_uat_oi_fiscal_codes_secret_id = azurerm_key_vault_secret.allowed_uat_oi_fiscal_codes.versionless_id

  apim_name                = data.azurerm_api_management.itn_internal_apim.name
  apim_resource_group_name = data.azurerm_api_management.itn_internal_apim.resource_group_name
  apim_id                  = data.azurerm_api_management.itn_internal_apim.id

  external_api_base_path = "ioweb/auth"
}
