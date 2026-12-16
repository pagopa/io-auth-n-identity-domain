######################
#  Common Variables  #
######################

variable "prefix" {
  type    = string
  default = "io"
  validation {
    condition = (
      length(var.prefix) < 6
    )
    error_message = "Max length is 6 chars."
  }
}

variable "env_short" {
  type = string
  validation {
    condition = (
      length(var.env_short) <= 1
    )
    error_message = "Max length is 1 chars."
  }
}

variable "location" {
  type        = string
  description = "Azure region"
}

variable "location_short" {
  type        = string
  description = "Azure region"
}

variable "domain" {
  type        = string
  description = "Domain name of the application"
}

variable "tags" {
  type        = map(any)
  description = "Resource tags"
}

variable "resource_group_name" {
  type        = string
  description = "Resource group name for the Function App services"
}

variable "subscription_id" {
  type        = string
  description = "Azure subscription ID"
}


################
#  Networking  #
################

variable "virtual_network_id" {
  type        = string
  description = "Virtual network to which the services will be connected"
}

variable "private_dns_zone_resource_group_name" {
  type        = string
  description = "The resource group containing the Private DNS Zone for private endpoints"
  default     = null
}

##########
#  APIM  #
##########

variable "apim_name" {
  type        = string
  description = "APIM Resource name"
}

variable "apim_resource_group_name" {
  type        = string
  description = "APIM Resource group name"
}

variable "apim_id" {
  type        = string
  description = "APIM Resource ID"
}

variable "external_api_base_path" {
  type        = string
  description = "Base path for API"
}


##############
# Monitoring #
##############

variable "log_analytics_workspace_id" {
  type        = string
  description = "Log Analytics Workspace ID for monitoring"
}

variable "application_insights" {
  type = object({
    id                = string
    connection_string = string
  })
  description = "Application Insights resource receiving telemetry"
}

variable "key_vault" {
  type = object({
    id                  = string
    name                = string
    resource_group_name = string
  })
  description = "Key Vault for storing secrets"
}

variable "action_group_id" {
  type        = string
  description = "The ID of the Action Group to invoke when an alert is triggered"
}

variable "allowed_uat_oi_fiscal_codes_secret_id" {
  type        = string
  description = "Versionless Key Vault secret ID for the shared allowed UAT OneIdentity fiscal codes"
}
