import numpy as np


def calculate_mape(y_true, y_pred) -> float:
    """
    Mean Absolute Percentage Error (MAPE).
    Output: persentase (0.0 sampai 100.0+)
    """
    y_true_arr = np.asarray(y_true, dtype=float)
    y_pred_arr = np.asarray(y_pred, dtype=float)
    if y_true_arr.size == 0 or np.any(y_true_arr == 0):
        return 0.0
    return float(np.mean(np.abs((y_true_arr - y_pred_arr) / y_true_arr)) * 100.0)


def calculate_smape(y_true, y_pred) -> float:
    """
    Symmetric Mean Absolute Percentage Error (sMAPE).
    Lebih stabil terhadap skala kecil atau perubahan tajam dibanding MAPE standar.
    """
    y_true_arr = np.asarray(y_true, dtype=float)
    y_pred_arr = np.asarray(y_pred, dtype=float)
    if y_true_arr.size == 0:
        return 0.0
    denom = (np.abs(y_true_arr) + np.abs(y_pred_arr)) / 2.0
    mask = denom > 0
    if not np.any(mask):
        return 0.0
    return float(np.mean(np.abs(y_true_arr[mask] - y_pred_arr[mask]) / denom[mask]) * 100.0)


def calculate_mae(y_true, y_pred) -> float:
    """
    Mean Absolute Error (MAE) dalam satuan harga (IDR).
    """
    y_true_arr = np.asarray(y_true, dtype=float)
    y_pred_arr = np.asarray(y_pred, dtype=float)
    if y_true_arr.size == 0:
        return 0.0
    return float(np.mean(np.abs(y_true_arr - y_pred_arr)))


def calculate_rmse(y_true, y_pred) -> float:
    """
    Root Mean Squared Error (RMSE) dalam satuan harga (IDR).
    """
    y_true_arr = np.asarray(y_true, dtype=float)
    y_pred_arr = np.asarray(y_pred, dtype=float)
    if y_true_arr.size == 0:
        return 0.0
    return float(np.sqrt(np.mean(np.square(y_true_arr - y_pred_arr))))


def calculate_bias(y_true, y_pred) -> float:
    """
    Prediction Bias = rata-rata (y_pred - y_true).
    Nilai positif berarti model cenderung over-predict; negatif berarti under-predict.
    """
    y_true_arr = np.asarray(y_true, dtype=float)
    y_pred_arr = np.asarray(y_pred, dtype=float)
    if y_true_arr.size == 0:
        return 0.0
    return float(np.mean(y_pred_arr - y_true_arr))


def calculate_interval_coverage(y_true, lower_bounds, upper_bounds) -> float:
    """
    Persentase nilai aktual yang berada di dalam prediction interval [lower, upper].
    """
    y_arr = np.asarray(y_true, dtype=float)
    lo_arr = np.asarray(lower_bounds, dtype=float)
    hi_arr = np.asarray(upper_bounds, dtype=float)
    if y_arr.size == 0:
        return 0.0
    hits = (y_arr >= lo_arr) & (y_arr <= hi_arr)
    return float(np.mean(hits) * 100.0)


def calculate_direction_accuracy(prev_price, actual_price, predicted_price) -> int:
    """
    Apakah arah pergerakan harga benar? (Directional Accuracy)
    """
    true_direction = 1 if actual_price >= prev_price else -1
    pred_direction = 1 if predicted_price >= prev_price else -1
    return 1 if true_direction == pred_direction else 0
