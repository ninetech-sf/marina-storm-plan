#!/bin/bash
# Emails someone when production fails, nears a free-plan limit, or costs anything.
#   infra/alerts.sh you@example.com    create or update (then confirm the email AWS sends)
#   infra/alerts.sh --undo             remove everything
# Free up to 10 alarms, 1,000 emails a month and any number of budgets without actions.
set -euo pipefail
email=${1:?email address, or --undo}
app=marina-storm-plan
account=$(aws sts get-caller-identity --query Account --output text)
topic=arn:aws:sns:$(aws configure get region):$account:$app-alerts

if [ "$email" = --undo ]; then
  aws cloudwatch delete-alarms --alarm-names $app-errors $app-awake $app-storage
  aws sns delete-topic --topic-arn "$topic"
  aws budgets delete-budget --account-id "$account" --budget-name $app-any-cost
  exit
fi

aws sns create-topic --name $app-alerts --output text
aws sns subscribe --topic-arn "$topic" --protocol email --notification-endpoint "$email" --output text

alarm() { # name, metric, description, then the options that differ
  aws cloudwatch put-metric-alarm --alarm-name "$app-$1" --metric-name "$2" --alarm-description "$3" \
    --namespace AWS/AmplifyGen3 --comparison-operator GreaterThanOrEqualToThreshold \
    --treat-missing-data notBreaching --alarm-actions "$topic" "${@:4}"
}
web="Name=AppName,Value=$app Name=EnvironmentName,Value=production"
database="$web Name=Branch,Value=production"

alarm errors Web5xxErrors "Holdfast answered with 5 or more server errors in 5 minutes." \
  --dimensions $web --statistic Sum --period 300 --evaluation-periods 1 --threshold 5
# The free plan pauses the backend after 100 capacity hours a month; awake all day it lasts about 8 days.
alarm awake BackendRequests "The Holdfast database was in use for 12 of the last 24 hours. At this pace the free plan could pause the app." \
  --dimensions $database --statistic Sum --period 3600 --evaluation-periods 24 --datapoints-to-alarm 12 --threshold 1
alarm storage DatabaseStorageBytes "The Holdfast database passed 800 MB. The free plan pauses it at 1 GB." \
  --dimensions $database --statistic Maximum --period 3600 --evaluation-periods 1 --threshold 800000000

# Credits are left out, so it warns even while they still cover the cost.
aws budgets describe-budget --account-id "$account" --budget-name $app-any-cost >/dev/null 2>&1 ||
  aws budgets create-budget --account-id "$account" \
    --budget "{\"BudgetName\":\"$app-any-cost\",\"BudgetType\":\"COST\",\"TimeUnit\":\"MONTHLY\",\"BudgetLimit\":{\"Amount\":\"0.01\",\"Unit\":\"USD\"},\"CostTypes\":{\"IncludeCredit\":false,\"IncludeRefund\":false}}" \
    --notifications-with-subscribers "[{\"Notification\":{\"NotificationType\":\"ACTUAL\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":100},\"Subscribers\":[{\"SubscriptionType\":\"EMAIL\",\"Address\":\"$email\"}]}]"
